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
    <p class="m-0">Four features of Tools+ do send something of yours out, and only when you use them:</p>
    <ul class="m-0 pl-5 list-disc flex flex-col gap-2">
      <li>
        <strong>Ask.</strong> It works only after you add your own Anthropic API key. Your questions, a summary of your
        account, any numbers you attach and whatever Ask looks up to answer (your builds, teams, echoes or pity, for example)
        then go from your browser straight to Anthropic. This site's server never gets them, or your key.
      </li>
      <li>
        <strong>Read with Claude, when you import echoes.</strong> It uses the same key. The screenshots you have it read go
        from your browser straight to Anthropic.
      </li>
      <li>
        <strong>Importing a Google Photos album.</strong> The album link and its photos pass through this site's server so
        your browser can read them. Tools+ doesn't save them there, but the company that hosts this site can keep the link in
        its request log for a while.
      </li>
      <li>
        <strong>Importing your pulls.</strong> The link you copy from the game goes from your browser straight to Kuro
        Games' own record server, which answers with your pull history.
      </li>
    </ul>
    <p class="m-0">
      Pages also read public files from other sites: Kuro Games' own news, this season's endgame data from a public feed,
      and pictures of resonators, weapons and echoes. Nothing from your account goes with those requests, though a site
      that holds pictures can tell which ones a page asked for.
    </p>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+: Ryan's privacy page describes the sign-in, its cookie and the assistant of wutheringtools.com. None
// of the three runs on this site (startSignIn.ts), and Tools+ has four features of its own that send something out.
// Ryan's text stays as it is; this says what holds here. If one of the four changes, change this with it: src/sim/ai/client.ts,
// src/sim/ai/tools/ (what Ask looks up), src/sim/echoScan/useClaudeEchoRead.ts, api/_lib/googlePhotos.ts, src/sim/convene/gachaImport.ts.
// cypress/e2e/plusPrivacyNote.cy.ts watches each of them on the network.
defineOptions({ name: "PrivacyPlusNote" });
</script>
