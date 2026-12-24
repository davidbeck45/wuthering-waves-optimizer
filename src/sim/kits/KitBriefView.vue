<template>
  <Nav cur-page="kit" :disable-mobile-nav="true"></Nav>
  <div class="kit plus-page plus-page--narrow" data-test-kit-brief :data-test-kit-name="entry?.name ?? ''">
    <RouterLink to="/kit" class="kit-link kit-back" data-test-kit-back>← All resonator briefs</RouterLink>

    <!-- an address no brief answers to: a name the engine does not have, or a resonator this app has no character for -->
    <div v-if="!entry" class="kit-card" data-test-kit-missing>
      <h1 class="kit-h1">No brief for “{{ wanted }}”</h1>
      <p class="kit-text">There is a brief for every resonator that both wuwa_calc and this app have. Check the spelling, or pick one from the list.</p>
      <RouterLink to="/kit" class="plus-btn plus-btn--primary mt-3">All resonator briefs</RouterLink>
    </div>

    <template v-else>
      <header class="kit-head kit-head--hero" :style="{ '--kit-el': elementColor(entry.element) }" data-test-kit-head>
        <CharacterAvatar :id="key" :size="60" dot :ring="elementColor(entry.element)" title="" />
        <div class="kit-head__body">
          <div class="kit-head__name">
            <h1 class="kit-h1" data-test-kit-title>{{ name }}</h1>
            <span v-if="headSide?.owned" class="kit-chip kit-chip--own" data-test-kit-head-own :title="`On your account: sequence ${headSide.sequence}, ${weaponDisplayName(headSide.weapon)} at refinement rank ${headSide.refinement}`">
              Yours: S{{ headSide.sequence }} R{{ headSide.refinement }}
            </span>
          </div>
          <p class="kit-muted"><span class="kit-head__el" aria-hidden="true"></span>{{ entry.element }} · {{ entry.weapon }} · {{ tierLabel(entry.tier) }} · {{ rolesOf(entry).map((r) => ROLE_LABEL[r]).join(", ") }}</p>
        </div>
        <KitBannerLine class="kit-head__banner" :keys="[key, entry.appKey]" :owned="headSide?.owned === true" />
      </header>

      <div v-if="state === 'loading'" class="kit-list" role="status" data-test-kit-loading>
        <span class="sr-only">Loading {{ name }}'s brief…</span>
        <div class="kit-skeleton"></div>
        <div class="kit-skeleton"></div>
        <div class="kit-skeleton"></div>
      </div>

      <div v-else-if="state === 'failed'" class="kit-card" role="alert" data-test-kit-failed>
        <p class="kit-text">{{ name }}'s brief did not load. The connection may have dropped; nothing is lost.</p>
        <button type="button" class="plus-btn plus-btn--primary mt-3" data-test-kit-retry @click="load">{{ TRY_AGAIN }}</button>
      </div>

      <template v-else-if="kit && file && account">
        <nav class="kit-toc" aria-label="Sections of this brief">
          <a
            v-for="s in sections"
            :key="s.id"
            :ref="(el) => tocLink(s.id, el as HTMLElement | null)"
            :href="`#${s.id}`"
            class="kit-pill"
            :aria-current="current === s.id ? 'location' : undefined"
            :data-test-kit-jump="s.id"
            @click.prevent="jump(s.id)">
            {{ s.label }}
          </a>
        </nav>

        <!-- the engine's kit is not the released game's (Lily: the 3.8 beta's): said before any figure, fed by the generator -->
        <Fold v-if="differs" card class="kit-warn" role="note" :title="differs.head" data-test-kit-differs>
          <ul class="kit-list mt-1">
            <li v-for="(row, n) in differs.rows" :key="n" class="kit-muted">{{ row }}</li>
          </ul>
          <p class="kit-muted mt-1">{{ differs.tail }}</p>
        </Fold>

        <Fold v-if="unmet" card class="kit-warn" role="note" :title="unmet.head" data-test-kit-unmet>
          <ul class="kit-list mt-1">
            <li v-for="(row, n) in unmet.rows" :key="n" class="kit-muted">{{ row }}</li>
          </ul>
          <p class="kit-muted mt-1">{{ unmet.tail }}</p>
        </Fold>

        <KitGlance v-if="build" v-model="picked" :builds="builds" :build="build" :rows="glance" :age="age" :compare-to="compareTo">
          <KitSkills :input="skillInput" :stamp="`${key}|${account.owned || build.id}|${accountTurn}`" :owned="hasBuild" :levels-to="`/account?focus=${encodeURIComponent(key)}&section=levels`" />
        </KitGlance>

        <!-- ---------------------------------------------------------------------------- On your account -->
        <section id="kit-account" class="kit-card kit-card--mine kit-section" aria-labelledby="kit-account-h" data-test-kit-account>
          <h2 id="kit-account-h" class="kit-h2">On your account</h2>
          <!-- owned: the header says at which sequence and with what -->
          <p v-if="!account.owned" class="kit-text" data-test-kit-owned>{{ ownedText(account, name, "") }}</p>
          <p class="kit-text" data-test-kit-next>{{ nextText(account, name) }}</p>

          <template v-if="account.ranked">
            <h3 class="kit-h3 mt-3">Your best team with {{ name }}</h3>
            <div class="kit-team" data-test-kit-ranked>
              <div class="kit-team__top">
                <span class="kit-team__name">{{ teamTitle(account.ranked.name, account.ranked.characterIds) }}</span>
                <span class="kit-team__dps">{{ compact(account.ranked.avgDamage) }} <span class="kit-team__unit">average damage per rotation</span></span>
              </div>
              <p class="kit-muted">
                <template v-if="account.ranked.dps">{{ compact(account.ranked.dps) }} DPS. </template>On your own builds, by {{ OWN_ENGINE }}: from your roster ranking saved in this
                browser, the same figure as on My roster rankings. Not comparable with wuwa_calc's figures below.
              </p>
              <div class="kit-actions">
                <RouterLink to="/my-rankings" class="plus-btn" data-test-kit-open-ranking>Open My roster rankings</RouterLink>
              </div>
            </div>
          </template>

          <template v-if="account.team">
            <h3 class="kit-h3 mt-3">{{ account.ranked ? "Of Riley's top teams, the best you can field" : "The best of Riley's top teams you can field" }}</h3>
            <KitTeamRow :team="account.team.team" :subject="kit.name" :cost="account.team.cost" :characters="characters" no-alts />
            <KitInstead :file="file!" :team="account.team.team" :cost="account.team.cost" :characters="characters" :owned="ownsMember" />
            <p class="kit-muted mt-1" data-test-kit-team-basis>
              {{ teamBasisText(account, dpsText(account.team.team.dps), kit.name) }}
              <template v-if="!account.hasRanking">
                No roster ranking is saved in this browser for your account as it is now:
                <RouterLink to="/my-rankings" class="kit-link" data-test-kit-rank>Rank my teams</RouterLink> scores the teams you can field on your builds.
              </template>
              <template v-else-if="!account.ranked">
                Your roster ranking has no team with {{ name }} in it: it scores the teams you saved and Riley's stock teams you can field.
                <RouterLink to="/my-rankings" class="kit-link" data-test-kit-open-ranking>Open My roster rankings</RouterLink>
              </template>
            </p>
          </template>
          <template v-else-if="account.wanted">
            <h3 class="kit-h3 mt-3">Riley's best team for {{ name }}</h3>
            <KitTeamRow :team="account.wanted.team" :subject="kit.name" :cost="account.wanted.cost" :characters="characters" no-alts />
            <KitInstead :file="file!" :team="account.wanted.team" :cost="account.wanted.cost" :characters="characters" :owned="ownsMember" />
            <p class="kit-muted mt-1" data-test-kit-missing-members>
              {{ missingText(account, name, kit.name, (m) => characterShortName(memberKey(m))) }}
              <template v-if="!account.hasRanking"><RouterLink to="/my-rankings" class="kit-link" data-test-kit-rank>Rank my teams</RouterLink> scores the teams you can field.</template>
            </p>
          </template>
          <template v-if="account.ifPulled">
            <h3 class="kit-h3 mt-3">If you pull {{ name }}: the best of Riley's teams with them you could field</h3>
            <KitTeamRow :team="account.ifPulled.team" :subject="kit.name" :cost="account.ifPulled.cost" :characters="characters" />
            <p class="kit-muted mt-1" data-test-kit-if-pulled>{{ pulledText(account, name, dpsText(account.ifPulled.team.dps)) }}</p>
          </template>

          <h3 class="kit-h3 mt-3">Next for {{ name }}</h3>
          <ul class="kit-next" data-test-kit-links>
            <li v-for="l in account.links" :key="l.id">
              <RouterLink :to="l.to" class="plus-btn" :title="l.why" :data-test-kit-link="l.id">{{ l.label }}</RouterLink>
            </li>
          </ul>
        </section>

        <!-- ---------------------------------------------------------------------------- how they are played -->
        <section id="kit-play" class="kit-card kit-section" aria-labelledby="kit-play-h" data-test-kit-play>
          <h2 id="kit-play-h" class="kit-h2">How {{ name }} is played</h2>
          <p class="kit-muted">
            One loop{{ account.owned ? ` at your S${account.sequence}` : " at S0" }}, by the order in which wuwa_calc first presses each move. ×2 means twice in one loop.
          </p>
          <KitLoop v-for="l in loops.slice(0, 1)" :key="l.id" :loop="l" :titled="loops.length > 1" />
          <details v-if="loops.length > 1" class="kit-more mt-2" data-test-kit-more-loops>
            <summary>The {{ loops.length === 2 ? "other build's loop" : `${loops.length - 1} other builds' loops` }}</summary>
            <KitLoop v-for="l in loops.slice(1)" :key="l.id" :loop="l" titled />
          </details>
          <div v-if="cueCard" class="kit-actions mt-3">
            <RouterLink :to="cueCard.to" class="plus-btn plus-btn--primary" data-test-kit-cue>Cue card: {{ cueCard.label }}</RouterLink>
          </div>
          <p v-if="cueCard" class="kit-muted mt-1">The cue card has the timing: when to swap, dash and jump in that team's whole rotation, with a play-along timer.</p>
        </section>

        <!-- ---------------------------------------------------------------------------- role -->
        <section id="kit-role" class="kit-card kit-section" aria-labelledby="kit-role-h" data-test-kit-role-section>
          <h2 id="kit-role-h" class="kit-h2">What {{ name }} does in a team</h2>
          <p v-for="(line, n) in roleLines" :key="`r${n}`" class="kit-text">{{ line }}</p>
          <p v-for="(line, n) in mixLines" :key="`m${n}`" class="kit-text">{{ line }}</p>
          <!-- Wuthering Tools+ batch 14: the Team buffs finder, held against this resonator's mix -->
          <p v-if="mixLines.length" class="kit-text">
            <RouterLink :to="buffsPath" class="kit-link font-semibold" data-test-kit-buffs>Team buffs that fit {{ name }}</RouterLink>
            <span class="kit-sub">every teammate's, weapon's, Sonata Effect's and echo's buff that reaches this damage, and which your account has.</span>
          </p>
          <template v-if="kit.notes.length">
            <p class="kit-label mt-3">Riley's own note on these teams</p>
            <p v-for="(note, n) in kit.notes" :key="`n${n}`" class="kit-note">“{{ note }}”</p>
          </template>
        </section>

        <!-- ---------------------------------------------------------------------------- teams -->
        <section id="kit-teams" class="kit-section" aria-labelledby="kit-teams-h" data-test-kit-teams>
          <h2 id="kit-teams-h" class="kit-h2">Best teams at each Team Cost</h2>
          <p class="kit-muted mb-2">
            A Team Cost is how invested the team is, from everyone at S0 to everyone at S6 with an R5 weapon. Open one for its
            members, {{ name }}'s part and more teams. The bar is its best team's DPS against the highest Team Cost's.
          </p>
          <p v-if="kit.teams.main === 0 && (kit.tier === 'Limited' || kit.tier === 'Standard')" class="kit-muted mb-2" data-test-kit-support-costs>
            {{ name }} is never the main DPS on Riley's table, so the Team Costs that raise one resonator (S2R1 DPS and up) raise the main DPS of each team, not {{ name }}:
            {{ name }} is at S0 in those, but at S2 in “S6R1 DPS · S2R1 supports” and S6 in “S6R5 all”. What {{ name }}'s own sequences add is under “What each step of investment is worth”.
          </p>
          <div class="kit-list">
            <KitCostCard v-for="c in costsOut" :key="c.cost" v-bind="costProps(c)" />
            <Fold v-if="costsIn.length" card :title="`At the other ${costsIn.length} Team Costs`" class="kit-fold" data-test-kit-other-costs>
              <div class="kit-list">
                <KitCostCard v-for="c in costsIn" :key="c.cost" v-bind="costProps(c)" />
              </div>
            </Fold>
          </div>
        </section>

        <!-- ---------------------------------------------------------------------------- sequences -->
        <section id="kit-sequences" class="kit-card kit-section" aria-labelledby="kit-sequences-h" data-test-kit-sequences>
          <h2 id="kit-sequences-h" class="kit-h2">Sequences that change how you play</h2>
          <div v-if="strip.steps.length" class="kit-strip" data-test-kit-strip>
            <p class="kit-muted">
              S1 to S6 at a glance: <span class="kit-strip__key kit-strip__key--change" aria-hidden="true">↻</span> changes the loop<template v-if="account.owned">,
              <span class="kit-strip__key kit-strip__key--have" aria-hidden="true">✓</span> you have it</template>. Choose a sequence for its note.
            </p>
            <div class="kit-strip__steps" role="group" aria-label="Sequences S1 to S6">
              <button
                v-for="st in strip.steps"
                :key="st.level"
                type="button"
                class="kit-strip__step"
                :class="{ 'kit-strip__step--change': st.kind, 'kit-strip__step--have': st.have, 'kit-strip__step--current': st.current }"
                :aria-pressed="st.level === stripLevel"
                :aria-label="`S${st.level}${st.kind ? `, ${CHANGE_WORDS[st.kind as keyof typeof CHANGE_WORDS].short}` : ', same loop'}${st.have ? ', you have it' : ''}${st.current ? ', your sequence' : ''}`"
                :data-test-kit-strip-step="st.level"
                :data-test-kit-strip-marks="[st.kind ? 'change' : '', st.have ? 'have' : '', st.current ? 'current' : ''].filter(Boolean).join(' ')"
                @click="stripPick = st.level"
                @focus="stripPick = st.level">
                <span class="kit-strip__level">S{{ st.level }}</span>
                <span class="kit-strip__icons" aria-hidden="true">{{ st.kind ? "↻" : "·" }}{{ st.have ? "✓" : "" }}</span>
              </button>
            </div>
            <div v-if="stripRow" class="kit-strip__note" aria-live="polite" data-test-kit-strip-note>
              <p class="kit-text">
                <b>S{{ stripRow.level }} · {{ stripRow.name || "No name in Riley's kit yet" }}</b>
                <span v-if="stripRow.kind" class="kit-chip kit-chip--change ml-1">{{ CHANGE_WORDS[stripRow.kind].short }}</span>
                <span v-if="account.owned" class="kit-chip ml-1" :class="{ 'kit-chip--own': stripRow.level <= account.sequence }">{{ stripRow.level <= account.sequence ? "you have it" : "not yet" }}</span>
              </p>
              <p v-if="stripRow.kind" class="kit-text">This sequence {{ CHANGE_WORDS[stripRow.kind].long }}.</p>
              <p v-if="stripRow.stepText" class="kit-muted">{{ stripRow.stepText }} over S{{ stripRow.level - 1 }}, in the ladder's team.</p>
              <p v-for="(c, n) in stripRow.caveats" :key="`c${n}`" class="kit-muted" data-test-kit-order-caveat>{{ c }}</p>
              <p v-if="stripRow.note" class="kit-note">{{ stripRow.note }}</p>
            </div>
          </div>
          <p v-if="!changes.length" class="kit-text" data-test-kit-no-changes>None. {{ name }} presses the same loop at every sequence: sequences add damage, not buttons.</p>
          <ul v-else class="kit-list" data-test-kit-changes>
            <li v-for="c in changes" :key="`${c.level}${c.kind}`" class="kit-text" :data-test-kit-change="`${c.level}-${c.kind}`">
              <b>{{ c.text }}.</b>
              <span v-if="account.owned" class="kit-chip ml-1" :class="{ 'kit-chip--own': c.level <= account.sequence }">{{ c.level <= account.sequence ? "you have it" : "not yet" }}</span>
              <span v-for="(d, n) in c.details" :key="n" class="kit-sub"><template v-if="d.loadouts.length">{{ d.loadouts.join("; ") }}: </template>{{ d.detail }}</span>
            </li>
          </ul>
          <p v-for="l in late" :key="l.title" class="kit-text mt-2">{{ l.title }} has no loop below S{{ l.minSequence }}.</p>

          <Fold title="Every sequence, with Riley's notes" class="kit-fold mt-3" data-test-kit-every-sequence>
          <p class="kit-muted">
            What each level adds to team DPS over the level below, in {{ name }}'s best {{ ladderCost }} team, and Riley's own note on how wuwa_calc
            models it.
          </p>
          <div class="mt-2">
            <div v-for="s in sequenceRows" :key="s.level" class="kit-seq" :data-test-kit-sequence="s.level">
              <div class="kit-seq__top">
                <span class="kit-chip" :class="{ 'kit-chip--own': account.owned && s.level <= account.sequence }">S{{ s.level }}</span>
                <span class="kit-seq__name">{{ s.name || "No name in Riley's kit yet" }}</span>
                <span v-if="s.kind" class="kit-chip kit-chip--change">{{ CHANGE_WORDS[s.kind].short }}</span>
                <span v-if="s.stepText" class="kit-chip" :class="s.step && s.step > 0.0005 ? 'kit-up' : ''">{{ s.stepText }}</span>
              </div>
              <p v-for="(c, n) in s.caveats" :key="`c${n}`" class="kit-muted">{{ c }}</p>
              <p v-if="s.note" class="kit-note">{{ s.note }}</p>
              <p v-else-if="!s.name" class="kit-note">Likely not modelled yet: it changes no figure here.</p>
            </div>
          </div>
          </Fold>
        </section>

        <!-- ---------------------------------------------------------------------------- ladder -->
        <section v-if="kit.ladder && ladderTeam" id="kit-ladder" class="kit-card kit-section" aria-labelledby="kit-ladder-h" data-test-kit-ladder>
          <h2 id="kit-ladder-h" class="kit-h2">What each step of investment is worth</h2>
          <p class="kit-muted">
            In {{ name }}'s best {{ ladderCost }} team, {{ ladderTeam }}: teammates stay as they are, {{ name }} stays on {{ kit.ladder.held.weapon }} with {{ kit.ladder.held.echo }} and
            {{ mainstatText(kit.ladder.held.mainstat) }}, and one thing moves at a time. All figures are team DPS (wuwa_calc).
          </p>

          <h3 class="kit-h3 mt-3">Sequences, on {{ kit.ladder.held.weapon }} R{{ kit.ladder.held.rank }}</h3>
          <KitBarChart
            name="seq"
            :caption="`Team DPS at each sequence of ${name}: a bar per level from zero, each with what it adds over the level below.`"
            :bars="seqChart.bars" />
          <p class="kit-text mt-1" data-test-kit-ladder-biggest>{{ seqChart.biggestText }}</p>
          <p v-if="steps.length && steps[0]!.level > 0" class="kit-muted" data-test-kit-ladder-from>
            Riley's run starts at S{{ steps[0]!.level }}: {{ steps[0]!.level > 1 ? `S0 to S${steps[0]!.level - 1} are` : "S0 is" }} not in it{{
              account.owned && account.sequence < steps[0]!.level ? `, so your S${account.sequence} has no bar here` : ""
            }}.
          </p>
          <p v-if="seqChart.lower.length" class="kit-muted" data-test-kit-ladder-lower>
            {{ seqChart.lower.map((l) => `S${l}`).join(", ") }} {{ seqChart.lower.length === 1 ? "reads" : "read" }} lower than the level below in Riley's run: that is wuwa_calc's figure, shown as it is.
          </p>
          <details class="kit-more mt-1" data-test-kit-ladder-figures="seq">
          <summary>Show the figures</summary>
          <div class="kit-table kit-table--4" role="table" aria-label="Team DPS at each sequence" data-test-kit-ladder-seq>
            <span class="kit-th" role="columnheader">Level</span>
            <span class="kit-th kit-num" role="columnheader">Team DPS</span>
            <span class="kit-th kit-num" role="columnheader">Over the level below</span>
            <span class="kit-th kit-num" role="columnheader">Over S{{ steps[0]?.level ?? 0 }}</span>
            <template v-for="s in steps" :key="s.level">
              <span :class="{ 'kit-you': account.owned && s.level === account.sequence }">S{{ s.level }}{{ account.owned && s.level === account.sequence ? " (you)" : "" }}</span>
              <span class="kit-num">{{ dpsText(s.dps) }}</span>
              <span class="kit-num" :class="{ 'kit-up': (s.step ?? 0) > 0.0005 }">{{ s.step == null ? "start" : signedPercent(s.step) }}</span>
              <span class="kit-num">{{ s.total == null ? "start" : signedPercent(s.total) }}</span>
            </template>
          </div>
          </details>
          <p v-if="shortLevels" class="kit-muted mt-1">At {{ shortLevels }} the standard substats fall short of the Energy Regen the loop asks for.</p>

          <template v-if="weapons.length > 1">
            <h3 class="kit-h3 mt-4">Weapons, at S{{ kit.ladder.held.sequence }}</h3>
            <KitBarChart
              name="weapons"
              wide
              :caption="
                holdsListedWeapon(weapons, kit.ladder.held)
                  ? `Team DPS on each weapon, best first, from zero: each against ${kit.ladder.held.weapon}, the weapon the rest of this section holds.`
                  : `Team DPS on each weapon, best first, from zero: each against the best of them (${kit.ladder.held.weapon}, which the rest of this section holds, is not in Riley's list).`
              "
              :bars="weaponBars" />
            <details class="kit-more mt-1" data-test-kit-ladder-figures="weapons">
            <summary>Show the figures</summary>
            <div class="kit-table kit-table--3" role="table" aria-label="Team DPS on each weapon" data-test-kit-ladder-weapons>
              <span class="kit-th" role="columnheader">Weapon</span>
              <span class="kit-th kit-num" role="columnheader">Team DPS</span>
              <span class="kit-th kit-num" role="columnheader">Against the best</span>
              <template v-for="w in weapons" :key="w.weapon">
                <span>{{ w.weapon }} R{{ w.rank }}<span class="kit-sub">{{ weaponKindLabel(w.kind) }}</span></span>
                <span class="kit-num">{{ dpsText(w.dps) }}</span>
                <span class="kit-num" :class="{ 'kit-down': w.vsBest < -0.0005 }">{{ w.vsBest ? signedPercent(w.vsBest) : "best" }}</span>
              </template>
            </div>
            </details>
            <p v-if="signatureLine" class="kit-text mt-2" data-test-kit-signature>{{ signatureLine }}</p>
          </template>

          <template v-if="ranks.length > 1">
            <h3 class="kit-h3 mt-4">{{ kit.ladder.held.weapon }} from R{{ ranks[0]!.rank }} to R{{ ranks.at(-1)!.rank }}, at S{{ kit.ladder.held.sequence }}</h3>
            <KitBarChart
              name="ranks"
              :caption="`Team DPS at each refinement rank of ${kit.ladder.held.weapon}, from zero: each with what it adds over the rank below.`"
              :bars="rankBars" />
            <details class="kit-more mt-1" data-test-kit-ladder-figures="ranks">
            <summary>Show the figures</summary>
            <div class="kit-table kit-table--3" role="table" aria-label="Team DPS at each refinement rank" data-test-kit-ladder-ranks>
              <span class="kit-th" role="columnheader">Rank</span>
              <span class="kit-th kit-num" role="columnheader">Team DPS</span>
              <span class="kit-th kit-num" role="columnheader">Over R{{ ranks[0]!.rank }}</span>
              <template v-for="r in ranks" :key="r.rank">
                <span>R{{ r.rank }}</span>
                <span class="kit-num">{{ dpsText(r.dps) }}</span>
                <span class="kit-num" :class="{ 'kit-up': (r.total ?? 0) > 0.0005 }">{{ r.total == null ? "start" : signedPercent(r.total) }}</span>
              </template>
            </div>
            </details>
          </template>
          <p v-if="ladderFailed" class="kit-text mt-3" data-test-kit-ladder-failed>{{ ladderFailed }}</p>
          <p class="kit-muted mt-3">
            Weapon, echoes and main stats stay the same in every row, so each reads as the worth of that step alone. For your own
            builds: <RouterLink to="/my-rankings" class="kit-link">What if</RouterLink> on My roster rankings, and <RouterLink to="/weapons" class="kit-link">Weapon value</RouterLink>.
          </p>
        </section>

        <!-- whose figures these are and how to read them, at the foot as on every other page (batch 31) -->
        <Fold card title="Whose figures these are" note="wuwa_calc's team DPS" data-test-kit-basis>
          <div class="kit-method">
            <p>Every figure here is wuwa_calc's team DPS on Riley's standard builds, not your account's. Team DPS is damage per second. Each team has a link to the same team at your account.</p>
            <p data-test-kit-table-hint>
              Team rankings opens on each team's average damage per rotation: choose the “Avg damage / rotation” heading there for team DPS. For some teams the two differ, by up to about
              6%: Team rankings shows the solver's estimate, this page the fight wuwa_calc plays with the same picks.
            </p>
            <p>{{ basisText(file._meta) }}</p>
            <p>{{ WHY_ENGINES_DIFFER }}</p>
            <p data-test-kit-source>
              From wuwa_calc at {{ file._meta.wuwaCalcCommit }} and this app at {{ file._meta.appCommit }}, {{ file._meta.generated }}. The words on this page are built from that data; the
              quoted notes are Riley's own.
            </p>
          </div>
        </Fold>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /kit/<name>: one resonator's brief (src/sim/kits/), from the generated tables and read against
// the account. Sections: On your account (owned or not, the best team they can field, the next sequence that changes
// the loop, links to act on it), the builds and the loop (the ones of that team first, onAccount.ts `leadLoadout`) with
// a link to the cue card, the role, the sequences that change how they are played, the best teams at every Team Cost (each a link into /rankings and to the same
// team at the account) and the investment ladder. Every figure is wuwa_calc's team DPS on Riley's standard builds and says
// so; the one figure of this app's engine (the cached roster ranking's) is labelled as that. The briefs are a file of
// their own, fetched here (load.ts): the page shows who it is about from the small index while they load, and Try again
// fetches them again after a dropped connection.
import Fold from "../ui/Fold.vue";
import { OWN_ENGINE, TRY_AGAIN } from "../display/terms";
import KitBannerLine from "./KitBannerLine.vue"; // batch 21 (lane f-pull): the resonator on a running banner
import { resolveCharacterEchoes } from "../../calculator/buildCharacterContext";
import { useBannerFeed } from "../convene/ui/useConvene";
import { fmtDate, fmtPctPoints } from "../display/format";
import { wornGearOf } from "../engine/wornGear";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { scrollBehavior } from "../a11y/shellA11y";
import { accountCharacterOf } from "../account/accountState";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterShortName, elementColor, isRosterCharacter, teamLabel, weaponDisplayName } from "../display/names";
import { WHY_ENGINES_DIFFER } from "../display/numberBasis";
import { teamTitle } from "../display/teamName";
import { compact } from "../myRankings/format";
import { rankingFingerprint, readCachedRanking, readSavedRanking } from "../myRankings/rankingCache";
import { accountKeyOf } from "../rankings/rileyNames";
import { rotationPath } from "../rotation/hash";
import { onAccountAdopted } from "../storage/crossTabSync";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import KitBarChart from "./KitBarChart.vue";
import KitCostCard from "./KitCostCard.vue";
import KitGlance from "./KitGlance.vue";
import KitInstead from "./KitInstead.vue";
import KitLoop from "./KitLoop.vue";
import KitSkills from "./KitSkills.vue";
import KitTeamRow from "./KitTeamRow.vue";
import { energyNeed, glanceLines, shortTitle, substatLines, substatName, versionOn } from "./glance";
import { loopSteps, type LoopSteps } from "./loopSteps";
import { costWidths, holdsListedWeapon, rankChart, sameWeaponName, sequenceChart, sequenceStrip, weaponChart } from "./ladderChart";
import {
  CHANGE_WORDS,
  ROLE_LABEL,
  basisText,
  costLabel,
  differsText,
  dpsText,
  echoText,
  energyText,
  ladderFailedText,
  unplayableWeapons,
  findKit,
  kitPath,
  kitSlug,
  kitsInApp,
  ladderSteps,
  orderCaveats,
  lateLoadouts,
  loadoutTitles,
  loopAt,
  loopChanges,
  mainOf,
  mainstatText,
  pickLayoutText,
  mixText,
  rankingsPath,
  rankSteps,
  roleText,
  rolesOf,
  signedPercent,
  teamOf,
  teamsByCost,
  tierLabel,
  unmetText,
  weaponKindLabel,
  weaponSteps,
  type KitMember,
  type KitTeam,
  type KitsFile,
  buildTeamsText,
} from "./kits";
import briefsUrl from "./data/kits.json?url"; // the file's address, not its contents: fetched below, with this page
import { BriefsError, KIT_INDEX_ENTRIES, loadKits } from "./load";
import { ifCalledOff, reloadOnce } from "../perf/chunkReload";
import { leadLoadout, missingText, nextText, onAccountOf, ownedText, pulledText, teamBasisText, type AccountSide, type RankedTeam } from "./onAccount";
import type { SkillInput } from "./skillOrder";
import "./kits.css";

const route = useRoute();
const router = useRouter();
const { characters } = storeToRefs(useCharacterStore()) as unknown as { characters: { value: Record<string, Record<string, any>> } };
const inventoryStore = useInventoryStore();
const { teams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: Array<Record<string, any>> } };

const wanted = computed(() => String(route.params.name ?? ""));
/** the briefs the app shows: its own character list decides */
const shownIndex = computed(() => kitsInApp(KIT_INDEX_ENTRIES, isRosterCharacter));
const entry = computed(() => findKit(shownIndex.value, wanted.value));
/** the key the account plays them under (a male Rover) */
const key = computed(() => (entry.value ? accountKeyOf(entry.value.appKey, characters.value ?? {}) : ""));
const name = computed(() => characterShortName(key.value));

useDocumentTitle(
  () => (entry.value ? `${name.value}: resonator brief — Wuthering Waves Calculator & Optimizer` : "Resonator brief — Wuthering Waves Calculator & Optimizer"),
  () =>
    entry.value
      ? `How ${name.value} is played in Wuthering Waves: builds, the sequences that change the rotation, best teams at every investment tier and what each sequence and weapon is worth, from the wuwa_calc engine and read against your account.`
      : "A brief per Wuthering Waves resonator from the wuwa_calc engine.",
);

// one address per brief: /kit/RoverAeroMale and /kit/Aero Rover both land on /kit/aero-rover
watch(
  [entry, wanted],
  () => {
    if (entry.value && wanted.value !== kitSlug(entry.value.name)) void router.replace({ path: kitPath(entry.value.name), query: route.query, hash: route.hash });
  },
  { immediate: true },
);

// ---- the briefs (their own chunk)
const file = shallowRef<KitsFile | null>(null);
const state = ref<"loading" | "ready" | "failed">("loading");
async function load(): Promise<void> {
  state.value = "loading";
  try {
    file.value = await loadKits(briefsUrl);
    state.value = "ready";
  } catch (err) {
    // a tab older than the site asks for a file the new build no longer has: one guarded reload fetches the new page
    // (as a lost chunk does, perf/chunkReload.ts); a dropped connection stays here, where Try again fetches it again
    const failed = (): void => void (state.value = "failed");
    if (err instanceof BriefsError && err.kind === "stale" && reloadOnce()) ifCalledOff(failed);
    else failed();
  }
}
const kit = computed(() => (file.value && entry.value ? file.value.kits[entry.value.name] ?? null : null));

// ---- the roster ranking, only if this browser already has one for the account as it is now (never scored here)
const rankedTeams = shallowRef<RankedTeam[] | null>(null);
const ranking = shallowRef<SkillInput["ranking"]>(null);
async function readRanking(): Promise<void> {
  try {
    for (const investment of [true, false]) {
      const fp = rankingFingerprint({
        characters: toRaw(characters.value ?? {}),
        echoes: toRaw(inventoryStore.echoes ?? []),
        teams: toRaw(teams.value ?? []),
        investment,
        autoTeamBuffs: autoTeamBuffs.value,
      });
      const hit = readCachedRanking(fp) ?? (await readSavedRanking(fp))?.ranking ?? null;
      if (hit && !hit.incomplete) {
        rankedTeams.value = hit.teams;
        ranking.value = hit;
        return;
      }
    }
  } catch {
    /* no ranking to show: the block offers the link instead */
  }
  rankedTeams.value = null;
  ranking.value = null;
}
/** counts the times another tab changed the account under this page: what was worked out on it is worked out again */
const accountTurn = ref(0);
onAccountAdopted(async () => {
  await readRanking();
  accountTurn.value += 1;
});

onMounted(() => {
  void load();
  void readRanking();
});

const side = (k: string): AccountSide | null => (characters.value?.[k] ? accountCharacterOf(k, characters.value[k]) : null);
const account = computed(() =>
  file.value && kit.value
    ? onAccountOf({ file: file.value, kit: kit.value, index: KIT_INDEX_ENTRIES, inApp: isRosterCharacter, characters: characters.value ?? {}, side, rankedTeams: rankedTeams.value })
    : null,
);

/** the account's own reading of them, for the header: known before the briefs load (the list's chip, in short) */
const headSide = computed(() => (key.value ? side(key.value) : null));

const memberKey = (m: KitMember): string => accountKeyOf(m.appKey, characters.value ?? {});
/** set up on the account: a 4★ or a Rover form that Riley only counts as everyone's is not the player's */
const ownsMember = (m: KitMember): boolean => side(memberKey(m))?.owned === true;
const labelOfTeam = (team: KitTeam): string => {
  const main = kit.value ? mainOf(team, kit.value.name) : null;
  return teamLabel(team.members.map(memberKey), main ? memberKey(main) : null);
};
const list = (items: string[]): string => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

const sections = computed(() => [
  { id: "kit-builds", label: "Build" },
  { id: "kit-account", label: "Your account" },
  { id: "kit-play", label: "How to play" },
  { id: "kit-role", label: "Role" },
  { id: "kit-teams", label: "Teams" },
  { id: "kit-sequences", label: "Sequences" },
  ...(kit.value?.ladder ? [{ id: "kit-ladder", label: "Investment" }] : []),
]);
function jump(id: string): void {
  current.value = id;
  document.getElementById(id)?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
}

// the section on screen, marked in the list that stays at the top (kits.css .kit-toc): the last section whose top has
// reached the upper quarter of the screen under the list. Read once a frame while the page scrolls; nothing runs while it is still.
const current = ref<string | null>(null);
const tocLinks = new Map<string, HTMLElement>();
function tocLink(id: string, el: HTMLElement | null): void {
  if (el) tocLinks.set(id, el);
  else tocLinks.delete(id);
}
let frame = 0;
function readCurrent(): void {
  frame = 0;
  const toc = document.querySelector<HTMLElement>(".kit-toc");
  // a section counts once its top is in the upper quarter under the list (a jump lands it there, scroll-margin-top)
  const line = (toc?.getBoundingClientRect().bottom ?? 0) + Math.min(160, window.innerHeight * 0.25);
  let on: string | null = null;
  for (const s of sections.value) {
    const el = document.getElementById(s.id);
    if (el && el.getBoundingClientRect().top <= line) on = s.id;
  }
  if (on !== current.value) current.value = on;
}
const onScroll = (): void => {
  if (!frame) frame = requestAnimationFrame(readCurrent);
};
onMounted(() => document.addEventListener("scroll", onScroll, { passive: true, capture: true }));
onBeforeUnmount(() => {
  document.removeEventListener("scroll", onScroll, { capture: true });
  if (frame) cancelAnimationFrame(frame);
});
// the marked chip stays in sight inside the sideways row
watch(current, (id) => {
  const el = id ? tocLinks.get(id) : null;
  const row = el?.parentElement;
  if (!el || !row || row.scrollWidth <= row.clientWidth) return;
  row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: scrollBehavior() });
});
watch(
  () => sections.value.map((s) => s.id).join() + (kit.value && file.value && account.value ? "|ready" : ""),
  () => void nextTick(readCurrent),
);

// ---- role
const roleLines = computed(() => (kit.value && file.value ? roleText(kit.value, name.value, file.value._meta.sustain.filter((n) => shownIndex.value.some((k) => k.name === n))) : []));
const mixLines = computed(() => (kit.value ? mixText(kit.value, name.value) : []));
const buffsPath = computed(() => ({ path: "/buffs", query: { for: kit.value ? kitSlug(kit.value.name) : "" } }));
const differs = computed(() => (kit.value ? differsText(kit.value, name.value) : null));
const unmet = computed(() => (kit.value ? unmetText(kit.value, name.value) : null));

// ---- how they are played
const titles = computed(() => (kit.value ? loadoutTitles(kit.value.loadouts) : []));
const titleOf = (n: number): string => titles.value[n]!.replace(kit.value!.name, name.value);
/** the builds as the page shows them: the one the account block's team fields them in, then by use on Riley's table */
const lead = computed(() => (file.value && kit.value && account.value ? leadLoadout({ file: file.value, kit: kit.value, inApp: isRosterCharacter }, account.value) : null));
/** the build on show, kept in the address: a reload and Back find it */
const picked = computed<string>({
  get: () => {
    const asked = String(route.query.build ?? "").toUpperCase();
    return kit.value?.loadouts.find((l) => l.id === asked)?.id ?? lead.value ?? kit.value?.loadouts[0]?.id ?? "";
  },
  set: (id) => void router.replace({ query: { ...route.query, build: id === lead.value ? undefined : id.toLowerCase() }, hash: route.hash }),
});
const loadouts = computed(() => (kit.value?.loadouts ?? []).map((l, n) => ({ l, n })).sort((a, b) => Number(b.l.id === picked.value) - Number(a.l.id === picked.value) || a.n - b.n));
const loops = computed(() => {
  const out: Array<{ id: string; title: string; steps: LoopSteps; locked: boolean; minSequence: number; shared: number }> = [];
  loadouts.value.forEach(({ l, n }) => {
    const at = loopAt(l, account.value?.sequence ?? 0);
    if (!at) return;
    const steps = loopSteps(at.casts, l.pick?.mainEcho);
    const locked = l.minSequence > (account.value?.sequence ?? 0);
    // builds that press the same loop (Aemeath's two Resonance Modes) are one paragraph under both names
    const same = out.find((o) => JSON.stringify(o.steps) === JSON.stringify(steps) && o.locked === locked && o.minSequence === l.minSequence);
    if (same) {
      same.title = `${same.title} and ${titleOf(n)}`;
      same.shared += 1;
    } else out.push({ id: l.id, title: titleOf(n), steps, locked, minSequence: l.minSequence, shared: 1 });
  });
  return out;
});
/** the cue card of the team the account plays them in (the ranking's, else Riley's best it can field), else of Riley's
 *  best team for them that the app can field */
const cueCard = computed(() => {
  const a = account.value;
  if (!a || !kit.value || !file.value) return null;
  if (a.play?.source === "ranking" && a.ranked) return { to: rotationPath({ kind: "chars", chars: a.play.keys }), label: teamTitle(a.ranked.name, a.ranked.characterIds) };
  const team = a.team ?? a.wanted;
  if (!team) return null;
  return { to: rotationPath({ kind: "chars", chars: team.keys }), label: labelOfTeam(team.team) };
});

// ---- sequences
const changes = computed(() => (kit.value ? loopChanges(kit.value).map((c) => ({ ...c, details: c.details.map((d) => ({ ...d, loadouts: d.loadouts.map((t) => t.replace(kit.value!.name, name.value)) })) })) : []));
const late = computed(() => (kit.value ? lateLoadouts(kit.value).map((l) => ({ ...l, title: l.title.replace(kit.value!.name, name.value) })) : []));
const steps = computed(() => ladderSteps(kit.value?.ladder ?? null));
const ladderCost = computed(() => costLabel(kit.value?.ladder?.cost ?? "s0r1"));
const sequenceRows = computed(() =>
  (kit.value?.sequences ?? []).map((s) => {
    const step = steps.value.find((x) => x.level === s.level)?.step ?? null;
    return { ...s, step, stepText: step == null ? "" : Math.abs(step) < 0.0005 ? "no DPS change" : `${signedPercent(step)} team DPS`, caveats: orderCaveats({ ...s, step }) };
  }),
);

// the S1–S6 strip: the same rows as "Every sequence", the one tapped or focused shows its note
const stripPick = ref<number | null>(null);
const strip = computed(() => sequenceStrip(sequenceRows.value, account.value?.owned ? account.value.sequence : null));
const stripLevel = computed(() => (stripPick.value != null && strip.value.steps.some((x) => x.level === stripPick.value) ? stripPick.value : strip.value.first));
const stripRow = computed(() => sequenceRows.value.find((r) => r.level === stripLevel.value) ?? null);
watch(wanted, () => (stripPick.value = null));

// ---- the build at a glance: one build, the one the account's team fields them in until another is chosen (`?build=`)
const ladderFailed = computed(() => (kit.value ? ladderFailedText(kit.value, name.value) : null));
const chosen = computed(() => loadouts.value.find(({ l }) => l.id === picked.value) ?? null);
const builds = computed(() => (kit.value?.loadouts ?? []).map((l, n) => ({ id: l.id, short: shortTitle(titleOf(n), name.value) })));
const pickTeam = computed(() => (chosen.value?.l.pick && file.value ? teamOf(file.value, chosen.value.l.pick.team) : null));
/** the player's own gear, null for a resonator they do not have */
const worn = computed(() => {
  const data = characters.value?.[key.value];
  if (!headSide.value?.owned || !data) return null;
  const echoes = toRaw(inventoryStore.echoes ?? []);
  return {
    weapon: weaponDisplayName(headSide.value.weapon),
    refinement: headSide.value.refinement,
    gear: Object.values(wornGearOf({ [key.value]: toRaw(data) }, echoes))[0] ?? null,
    lines: substatLines(resolveCharacterEchoes(toRaw(data).echoes ?? {}, echoes)),
  };
});
/** their Energy Regen on the resonator screen: this app's stats, no rotation is run. The calculator loads for it after the brief stands */
const haveEr = ref<number | null>(null);
let erRun = 0;
watch(
  [worn, state],
  async ([w, s]) => {
    const run = ++erRun;
    haveEr.value = null;
    if (!w?.gear || s !== "ready") return;
    const have = await import("../energy/energyHave")
      .then(({ menuEnergyRegen }) => menuEnergyRegen(key.value, toRaw(characters.value), toRaw(inventoryStore.echoes ?? [])))
      .catch(() => null);
    if (run === erRun) haveEr.value = have;
  },
  { immediate: true },
);
/** the calculator can score them on the player's own build */
const hasBuild = computed(() => Boolean(headSide.value?.owned && characters.value?.[key.value]?.weapon));
const skillInput = () => ({
  appKey: kit.value!.appKey,
  name: name.value,
  build: chosen.value!.l,
  characters: toRaw(characters.value ?? {}),
  echoes: toRaw(inventoryStore.echoes ?? []),
  teams: toRaw(teams.value ?? []),
  autoTeamBuffs: autoTeamBuffs.value,
  ranking: ranking.value,
});
const wearsFive = computed(() => worn.value?.gear?.stats.length === 5);
/** the stats to aim for on the resonator screen (standardBuild.ts): stats only as well, after the brief stands */
const aim = shallowRef<{ id: string; line: { value: string; have: string } | null } | null>(null);
let aimRun = 0;
watch(
  [chosen, state, characters, () => inventoryStore.echoes],
  async ([c, s]) => {
    const run = ++aimRun;
    if (!c || s !== "ready" || !kit.value) return;
    const id = `${key.value}|${c.l.id}`;
    if (aim.value?.id !== id) aim.value = null;
    const mine = headSide.value?.owned ? { characters: toRaw(characters.value ?? {}), echoes: toRaw(inventoryStore.echoes ?? []) } : null;
    const line = await import("./standardBuild")
      .then(async ({ aimStats, aimText, aimHave }) => {
        const r = await aimStats(key.value, c.l, mine);
        return r?.stats.length ? { value: aimText(r.stats), have: aimHave(r.stats) } : null;
      })
      .catch(() => null);
    if (run === aimRun) aim.value = { id, line };
  },
  { immediate: true },
);
/** the team line: the account's own (its ranking's, else Riley's best it can field) for the build that team uses, else
 *  the best team of the build on show */
const bestTeam = computed(() => {
  const a = account.value;
  const pick = chosen.value?.l.pick;
  if (!a || !pick) return [];
  const line = (value: string, note: string, missing: string[] = []) => [
    { id: "team", label: "Best team", value, worn: missing.length ? null : { ok: true, text: "" }, note: missing.length ? `${note}, you are missing ${list(missing)}` : note },
  ];
  const isLead = picked.value === (lead.value ?? kit.value?.loadouts[0]?.id);
  if (isLead && a.ranked) return line(teamTitle(a.ranked.name, a.ranked.characterIds), `${compact(a.ranked.avgDamage)} damage per rotation on your builds`);
  const riley = isLead ? (a.team ?? a.wanted) : pickTeam.value && { team: pickTeam.value, cost: pick.cost };
  if (!riley) return [];
  const note = `${dpsText(riley.team.dps)} team DPS at ${costLabel(riley.cost)}`;
  const missing = riley.team.members.filter((m) => !a.has(m)).map((m) => characterShortName(memberKey(m)));
  // a resonator the account lacks: the build alone; who is missing stands in the account's own part
  if (missing.length && !a.owned) return line(labelOfTeam(riley.team), note).map((r) => ({ ...r, worn: null }));
  return line(labelOfTeam(riley.team), note, missing);
});
const glance = computed(() => {
  const l = chosen.value?.l;
  const a = account.value;
  if (!l?.pick || !a) return [];
  const need = energyNeed(l);
  const have = haveEr.value;
  const team = pickTeam.value;
  const others = list(team?.members.filter((m) => m.name !== kit.value?.name).map((m) => characterShortName(memberKey(m))) ?? []);
  return [
    ...glanceLines(l, worn.value),
    {
      id: "energy",
      label: "Energy Regen",
      value: need == null ? "None: the Liberation costs no energy" : need <= 100 ? "The base 100% is enough" : `About ${need}%${others ? ` with ${others}` : ""}`,
      worn: need == null || have == null ? null : { ok: have >= need, text: fmtPctPoints(have) },
      short: need != null && have != null && have < need,
    },
    ...bestTeam.value,
    // while the figures are worked out the row holds its place with a line as long, unseen: nothing under it moves
    ...(aim.value && !aim.value.line
      ? []
      : [
          {
            id: "aim",
            label: "Stats to aim for",
            value: aim.value?.line?.value ?? "ATK 2,000 to 2,000 · Crit Rate 70 to 80% · Crit DMG 200 to 200%",
            worn: (aim.value ? aim.value.line!.have : wearsFive.value) ? { ok: false, text: aim.value?.line?.have || "2,000 · 70% · 200%" } : null,
            note: `On the resonator screen, ${wearsFive.value ? "your gear " : ""}with good to perfect substats`,
            pending: !aim.value,
          },
        ]),
  ];
});
const build = computed(() => {
  const l = chosen.value?.l;
  if (!l || !kit.value) return null;
  const noPlay = unplayableWeapons(kit.value);
  const others = l.weapons
    .filter((w) => w.name !== l.pick?.weapon)
    .map((w) => `${w.name} (${weaponKindLabel(w.kind)}${noPlay.has(w.name) ? `; Riley's engine cannot play ${name.value}'s loop on it in the ladder's team` : ""})`);
  const echoes = l.echoes.filter((e) => e.main !== l.pick?.mainEcho || e.sets.join() !== l.pick.sets.join()).map(echoText);
  return {
    id: l.id,
    mode: l.mode,
    more: [
      { label: "Other weapons", text: others.join(", ") },
      { label: "Other echoes", text: echoes.join("; ") },
      { label: "Main stats", text: `${pickLayoutText(l.layouts, l.pick, "")}.` },
      { label: "Substats, in order", text: `${l.substats.slice(0, 5).map(substatName).join(" > ")}, then ${l.substats[5]}. This is Riley's standard order (ChemX32). High Invest: ${l.substatsHigh.slice(0, 5).map(substatName).join(" > ")}.` },
      { label: "Energy Regen", text: energyText(l, file.value?._meta.erRoll ?? 0) },
      { label: "Crit Rate", text: l.minCritRate ? `The kit wants at least ${l.minCritRate}% Crit Rate on the resonator screen.` : "" },
      { label: "Used in", text: `${buildTeamsText(l.teams, l.main, l.support)}.` },
    ].filter((r) => r.text),
  };
});
const compareTo = computed(() => `${rankingsPath(chosen.value?.l.pick?.cost ?? "", pickTeam.value?.members.map((m) => m.name) ?? [])}&cm=${kit.value?.name.replace(/ /g, "") ?? ""}`);
const { banners } = useBannerFeed();
/** "From version 4.0, Dec 22": the version live on the day the table was made, by Kuro's own banner notices */
const age = computed(() => {
  const day = file.value?._meta.generated ?? "";
  const version = versionOn(day, banners.value);
  return `From ${version ? `version ${version}, ` : ""}${fmtDate(`${day}T12:00:00`)}`;
});

// ---- teams and the ladder
const costs = computed(() => (kit.value && file.value ? teamsByCost(file.value, kit.value, isRosterCharacter) : []));
/** the Team Cost that opens by itself: the one the account's own team was read at, else Riley's default view */
const openCost = computed(() => account.value?.team?.cost ?? account.value?.wanted?.cost ?? "s0r1");
const ladderTeam = computed(() => {
  if (!kit.value?.ladder || !file.value) return "";
  // the ladder runs in Riley's best team as generated; when the app lacks one of its members it is still that team, so it is named as it is
  const team = teamOf(file.value, kit.value.ladder.team);
  return team ? team.members.map((m) => (isRosterCharacter(m.appKey) ? characterShortName(memberKey(m)) : m.name)).join(" · ") : "";
});
const weapons = computed(() => weaponSteps(kit.value?.ladder ?? null));
const ranks = computed(() => rankSteps(kit.value?.ladder ?? null));
// the charts: the same rows as the tables, scaled and worded (ladderChart.ts)
const seqChart = computed(() => sequenceChart(steps.value, account.value?.owned ? account.value.sequence : null));
const ownWeaponName = computed(() => (account.value?.owned && account.value.weapon ? weaponDisplayName(account.value.weapon) : null));
const weaponBars = computed(() => (kit.value?.ladder ? weaponChart(weapons.value, kit.value.ladder.held, ownWeaponName.value) : []));
const rankBars = computed(() =>
  rankChart(ranks.value, kit.value?.ladder && account.value?.owned && sameWeaponName(ownWeaponName.value, kit.value.ladder.held.weapon) ? account.value.refinement : null),
);
const costBar = computed(() => costWidths(costs.value));
/** what stands out of the fold: the Team Cost that opens by itself, the one nearest to the account, and the first of the others */
const costsOut = computed(() => {
  const nearest = account.value?.owned ? account.value.nearest : null;
  const own = costs.value.filter((c) => c.cost === openCost.value || c.cost === nearest);
  const first = costs.value.find((c) => !own.includes(c));
  return costs.value.filter((c) => own.includes(c) || c === first);
});
const costsIn = computed(() => costs.value.filter((c) => !costsOut.value.includes(c)));
const costProps = (c: (typeof costs.value)[number]) => ({
  c,
  open: c.cost === openCost.value,
  nearest: account.value?.owned === true && c.cost === account.value.nearest,
  bestLabel: c.teams[0] ? labelOfTeam(c.teams[0]) : "",
  bar: costBar.value[c.cost] ?? 0,
  subject: kit.value?.name ?? "",
  characters: characters.value,
});
const shortLevels = computed(() => list(steps.value.filter((s) => s.short).map((s) => `S${s.level}`)));
/** "The signature is worth +13.5 % team DPS over the best other weapon here." */
const signatureLine = computed(() => {
  const sig = weapons.value.find((w) => w.kind === "Limited");
  const other = weapons.value.find((w) => w.kind !== "Limited");
  if (!sig || !other || !other.dps) return "";
  const gain = (sig.dps - other.dps) / other.dps;
  return `${sig.weapon} (the signature) at R${sig.rank} is worth ${signedPercent(gain)} team DPS over ${other.weapon} R${other.rank}, the best other weapon modelled.`;
});
</script>
