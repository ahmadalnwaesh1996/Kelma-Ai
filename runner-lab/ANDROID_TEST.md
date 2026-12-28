# Run the local handshake lab on Android

This is an optional manual browser check. It runs only on the Android device and
does not deploy anything or execute user-provided code.

## 1. Install the local tools

1. Install Termux from its official F-Droid listing: https://f-droid.org/packages/com.termux/
2. Open Termux and run:

   ```sh
   pkg update
   pkg install git nodejs-lts
   ```

3. If Termux asks for confirmation, review the package list and confirm.

## 2. Download the test branch

Run:

```sh
git clone --branch runner-lifecycle-rebuild https://github.com/ahmadalnwaesh1996/Kelma-Ai.git
cd Kelma-Ai
```

If the repository is private or GitHub asks for authentication, stop here; do not paste a password, access token, or secret into this guide or a chat.

## 3. Start the two local origins

Run:

```sh
node runner-lab/server.mjs
```

Keep Termux open. It should print two addresses:
- Parent: http://127.0.0.1:4173
- Runner: http://127.0.0.1:4174

## 4. Open the browser test

1. Open Chrome on the same Android device.
2. Visit http://127.0.0.1:4173
3. Wait up to 8 seconds.

Expected result: the parent page shows PASS and the frame page reports that READY was sent. The fixed Worker policy and top-navigation probe results should also appear.

## 5. Observe the iframe Worker lifecycle

1. On the parent page, press **Start Worker lifecycle observation** once.
2. Wait for the message that the lifecycle Worker connected.
3. Press **Recreate isolated frame session** once.
4. Wait 2.5 seconds for the observation result.
5. Record the exact result shown:
   - Heartbeats after removal: the old MessagePort remained active during this observation window.
   - No heartbeat after removal: no message arrived during the window; this does not prove Worker termination.
   - Worker not ready / error: the lifecycle observation is inconclusive; do not interpret it as a pass.

If the parent shows FAIL or the browser console reports an error, capture the visible error and stop. Do not proceed to any code execution test.

## 6. Stop the local servers

Return to Termux and press Ctrl+C. In Termux, Ctrl is commonly sent with Volume Down + C.

## Important limits

- This checks fixed messages between two local origins and one fixed Worker lifecycle observation.
- It does not run JavaScript or Python submitted by a user.
- A silent MessagePort after iframe removal does not prove Worker termination.
- It does not validate resource limits, all browser cleanup behavior, or a production iframe policy.
- A PASS is not approval to deploy or enable a code runner.
