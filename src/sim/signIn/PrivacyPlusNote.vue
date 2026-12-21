<template>
  <section
    lang="en"
    class="not-prose bg-base-200 text-base-content rounded-2xl p-4 sm:p-5 flex flex-col gap-3 max-w-3xl leading-relaxed"
    aria-labelledby="privacy-plus-title"
    data-test-privacy-plus>
    <h2 id="privacy-plus-title" class="text-xl font-bold m-0">On Wuthering Tools+</h2>
    <p class="m-0">
      This site has no sign-in. The policy on this page is also the one for wutheringtools.com, where some invited people
      sign in with Discord and use a build assistant. Neither runs here: Tools+ sets no sign-in cookie, keeps no Discord
      name, and sends nothing to OpenAI.
    </p>
    <p class="m-0">Three features of Tools+ do send something of yours out, and only when you use them:</p>
    <ul class="m-0 pl-5 list-disc flex flex-col gap-2">
      <li>
        <strong>Ask.</strong> It works only after you add your own Anthropic API key. Your questions, a summary of your
        account and any numbers you attach then go from your browser straight to Anthropic. This site's server never gets
        them, or your key.
      </li>
      <li>
        <strong>Importing a Google Photos album.</strong> The album link and its photos pass through this site's server so
        your browser can read them. Tools+ doesn't save them there.
      </li>
      <li>
        <strong>Importing your pulls.</strong> The link you copy from the game goes from your browser straight to Kuro
        Games' own record server, which answers with your pull history.
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+: Ryan's privacy page describes the sign-in, its cookie and the assistant of wutheringtools.com. None
// of the three runs on this site (startSignIn.ts), and Tools+ has three features of its own that send something out.
// Ryan's text stays as it is; this says what holds here. If one of the three changes, change this with it: src/sim/ai/client.ts,
// api/_lib/googlePhotos.ts, src/sim/convene/gachaImport.ts.
defineOptions({ name: "PrivacyPlusNote" });
</script>
