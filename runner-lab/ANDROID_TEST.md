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
git clone --branch runner-isolated https://github.com/ahmadalnwaesh1996/Kelma-Ai.git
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

Expected result: the parent page shows PASS and the frame page reports that READY was sent.

If it shows FAIL, capture the visible error and stop. Do not proceed to any code execution test.

## 5. Stop the local servers

Return to Termux and press Ctrl+C. In Termux, Ctrl is commonly sent with Volume Down + C.

## Important limits

- This checks only a fixed READY message between two different local origins.
- It does not run JavaScript or Python submitted by a user.
- It does not validate a Worker, resource limits, network blocking in a Worker, or a production iframe policy.
- A PASS is not approval to deploy or enable a code runner.
