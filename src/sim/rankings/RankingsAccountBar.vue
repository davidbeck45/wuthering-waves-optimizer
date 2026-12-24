<template>
  <div ref="barEl" class="wt-account-bar plus-surface relative z-30 border-b border-base-300 bg-base-100 text-sm" :class="{ 'wt-account-bar--compact': compact, 'wt-account-bar--team': team, 'wt-account-bar--open': open }" data-test-rankings-account-bar>
    <!-- consistency-01: the switch Account and My roster carry, so the third page of the three has it too. Not on a phone:
         there the bar is one row and the first screen belongs to the teams (the bottom bar and Tools+ reach the other two) -->
    <h1 v-if="compact" class="sr-only">Team rankings</h1>
    <WorkStatus :busy="run.busy" :busy-text="isMine ? 'Working out the teams at your account' : 'Working out the teams'" :done-text="run.failed ? '' : run.teams === null ? 'Team ready' : `${run.teams} teams listed`" />
    <!-- a team open on a desktop: its own name, and of the list's controls the two that act on it too (whose sequences, which
         substats). The filters and the views change nothing on screen there and took 60 px off the team -->
    <PlusPageHeader v-if="!compact" :title="team ? teamTitle(team.members) : 'Team rankings'" :keep-title="!!team" class="wt-rank-head">
      <template #nav><PageGroupTabs current="rankings" /></template>
      <template #actions>
        <RunStatus v-if="!team || run.busy || run.failed" :state="run.busy ? 'working' : run.failed ? 'failed' : 'fresh'" busy-verb="Working out teams" :done="solving?.done" :total="solving?.total" :text="run.busy || run.failed ? null : run.teams === null ? 'Up to date' : `${run.teams} teams, up to date`" />
        <button type="button" class="plus-btn" :disabled="syncing" :title="syncTitle" data-test-rankings-sync @click="sync">
          <span v-if="syncing" class="plus-spin" aria-hidden="true"></span>
          {{ syncing ? "Syncing…" : "Sync my teams" }}
        </button>
        <button v-if="undoRecord && !report" type="button" class="plus-btn" :title="undoTitle" data-test-rankings-sync-undo @click="undoSync">Undo sync</button>
        <button type="button" class="wt-beta plus-btn plus-btn--ghost" :aria-expanded="open === 'beta'" data-test-rankings-beta @click="toggle('beta', $event)">How to read</button>
      </template>
      <!-- one team, one number: on My account, say what the rows are run on (why /account reads differently is in How to read). A phone
           keeps the bar to two rows (its card list heads itself with the spread): the line sits in ⋯ by the Substats pick -->
      <template v-if="!team" #default><template v-if="isMine"
        ><span data-test-rankings-basis>{{ mineIntro(subsMode, ownedOnly) }}</span>
        <span v-if="subsMode === 'm'" data-test-rankings-subs-hint>{{ " " }}{{ wearersText }}</span>
        {{ " " }}<button v-if="subsMode !== 'm'" type="button" class="plus-link" data-test-rankings-own-echoes @click="setSubs('m')">Use my substats</button></template
      >
      <template v-else>Every team on Riley31415's wuwa_calc, strongest first, everyone at the same investment.<span v-if="subsMode === 'm'" data-test-rankings-subs-hint>{{ " " }}{{ wearersText }}</span></template></template>
    </PlusPageHeader>
    <div class="wt-bar-row flex gap-2" :class="compact ? 'items-start' : 'items-center'">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
        <!-- the one state control: My account, or one of Riley's investment tiers (his Team Cost box, hidden) -->
        <!-- min-w-0, never shrink-0: between 768 px and a wide desktop the summary truncates rather than running under the buttons on the right -->
        <div class="flex min-w-0 max-w-full items-center gap-1.5" :class="compact ? 'w-full' : ''">
          <SegControl class="wt-state shrink-0" :model-value="isMine" :options="STATES" label="Whose sequences and weapons" @update:model-value="setMine">
            <template #option="{ option }">
              <!-- the narrowest phones at 130 % text: short labels, so the tier select and "26 set up" keep a readable width -->
              <span class="max-[409px]:hidden">{{ option.label }}</span><span class="min-[410px]:hidden">{{ option.value ? "Mine" : "Riley" }}</span>
            </template>
          </SegControl>
          <select v-if="!isMine" class="select select-bordered select-xs" :class="compact ? 'w-0 min-w-0 flex-1 pr-6' : 'w-auto max-w-48'" :value="tierCode" :title="tierTitle" aria-label="Investment tier" data-test-rankings-tier @change="setTier(($event.target as HTMLSelectElement).value)">
            <option v-for="t in RILEY_TIERS" :key="t.code" :value="t.code" :title="t.title">{{ t.label }}</option>
          </select>
          <template v-else-if="!compact && !team">
            <label class="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs" title="hide teams with a limited resonator you have not set up (equipped a weapon on)">
              <input type="checkbox" class="checkbox checkbox-primary checkbox-xs" :checked="ownedOnly" data-test-rankings-owned-only @change="setOwnedOnly(($event.target as HTMLInputElement).checked)" />
              <span>Teams I can field</span>
            </label>
            <span class="min-w-0 truncate text-xs tabular-nums opacity-60" :title="`${summaryText}. ${OWNED_NOTE}`" data-test-rankings-account-summary>
              {{ account.summary.owned }} of {{ account.summary.characters }} set up · {{ account.summary.s6 }} at S6<template v-if="!account.summary.owned"> · equip a weapon on a resonator to count them as owned</template>
            </span>
          </template>
          <button v-else-if="compact" type="button" class="btn btn-xs min-w-0 shrink flex-nowrap gap-1 overflow-hidden px-1.5 tabular-nums" :aria-expanded="open === 'info'" :aria-label="`Your account: ${summaryText}`" data-test-rankings-info @click="toggle('info', $event)">
            <svg viewBox="0 0 24 24" class="size-3.5 shrink-0 max-[449px]:hidden" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" stroke-linecap="round" /></svg>
            <span class="truncate" data-test-rankings-info-text>{{ account.summary.owned }} set up</span>
          </button>
        </div>

        <label v-if="!compact" class="flex items-center gap-1.5 text-xs">
          <span class="opacity-70">Substats</span>
          <select class="select select-bordered select-xs" :value="subsMode" :title="subsTitle" data-test-rankings-subs @change="setSubs(($event.target as HTMLSelectElement).value)">
            <option value="">Standard (ChemX32)</option>
            <option value="h">High investment</option>
            <option value="m">My builds (my substats)</option>
          </select>
        </label>

        <!-- Main DPS / With / Without: Riley's own resonator filter (hash m= / r= / xm= + xr=) as chips; on a phone the row starts with
             Search (Riley's aside, docked under its header), which used to take a toolbar row of its own -->
        <div v-if="!team" :class="compact ? 'wt-chiprow order-last flex w-full min-w-0 items-center gap-1.5' : 'contents'">
        <button
          v-if="compact"
          type="button"
          class="wt-search btn btn-xs btn-square shrink-0"
          aria-label="Search and compare: resonators, weapons, echoes, sequences"
          title="Search and compare: resonators, weapons, echoes, sequences"
          data-test-rankings-search
          @click="toggleRankingsSearch()">
          <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" stroke-linecap="round" /></svg>
        </button>
        <div class="wt-chips flex min-w-0 items-center gap-1.5" :class="compact ? 'flex-1 flex-nowrap overflow-x-auto' : 'flex-wrap'" data-test-rankings-chips>
          <div v-for="g in CHIP_GROUPS" :key="g.id" class="flex shrink-0 items-center gap-1" :data-test-rankings-chip-group="g.id">
            <button
              type="button"
              class="wt-chip-add btn btn-xs max-w-44 flex-nowrap gap-1 px-2.5"
              :class="{ 'wt-chip-add--on': open === `pick-${g.id}` || (compact && groups[g.id].length) }"
              :aria-expanded="open === `pick-${g.id}`"
              :title="g.title"
              :data-test-rankings-chip-add="g.id"
              @click="toggle(`pick-${g.id}`, $event)">
              <span class="shrink-0">{{ g.label }}</span>
              <!-- a phone shows what a group holds in its button (the picker lists and removes them) -->
              <span v-if="compact && groups[g.id].length" class="min-w-0 truncate font-normal opacity-80" :class="{ 'line-through': g.id === 'without' }" :data-test-rankings-chip-summary="g.id">{{ groups[g.id].length === 1 ? groups[g.id][0] : `${groups[g.id].length}` }}</span>
              <svg v-else viewBox="0 0 24 24" class="size-3 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round" /></svg>
            </button>
            <button
              v-for="name in compact ? [] : groups[g.id]"
              :key="name"
              type="button"
              class="wt-chip"
              :class="{ 'wt-chip--out': g.id === 'without' }"
              :title="`${g.id === 'without' ? 'Teams without' : g.id === 'main' ? 'Teams led by' : 'Teams with'} ${name}: press to remove`"
              :data-test-rankings-chip="name"
              @click="removeName(name)">
              <span class="wt-dot" :style="{ background: colorOf(name) }"></span>
              <span class="truncate">{{ name }}</span>
              <svg viewBox="0 0 24 24" class="size-3 opacity-60" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg>
            </button>
          </div>
          <button v-if="chipCount > 1" type="button" class="btn btn-ghost btn-xs shrink-0 px-1.5 opacity-70" title="remove every Main DPS / With / Without filter" data-test-rankings-chips-clear @click="clearChips">Clear</button>
          <label v-if="!compact && unreleasedNames.length" class="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs" :title="`${unreleasedTitle}. ${unreleasedNote}`">
            <input type="checkbox" class="checkbox checkbox-primary checkbox-xs" :checked="showUnreleased" data-test-rankings-unreleased @change="setRankingsShowUnreleased(($event.target as HTMLInputElement).checked)" />
            <span>Unreleased resonators</span>
          </label>
          <label v-if="!compact && missingNames.length && !unreleasedNames.length" class="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs" :class="importableLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'" :title="importableTitle">
            <input type="checkbox" class="checkbox checkbox-primary checkbox-xs" :checked="importable" :disabled="importableLocked" data-test-rankings-importable @change="setImportable(($event.target as HTMLInputElement).checked)" />
            <span>Only teams I can import</span>
          </label>
        </div>
        </div>
      </div>

      <!-- right: stays on the first row however the left wraps -->
      <div class="flex min-h-6 shrink-0 items-center gap-1.5">
        <template v-if="!compact && !team">
          <button type="button" class="btn btn-xs max-w-56 gap-1" :aria-expanded="open === 'views'" title="saved views: named copies of the current tier, filters and compares" data-test-rankings-views @click="toggle('views', $event)">
            <span class="truncate" data-test-rankings-views-current>{{ selectedView || "Views" }}</span>
            <svg viewBox="0 0 24 24" class="size-3 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        </template>
        <button v-else-if="compact" type="button" class="btn btn-xs btn-square" :aria-expanded="open === 'menu'" aria-label="More: substats, sync, views, how to read" data-test-rankings-menu @click="toggle('menu', $event)">
          <svg viewBox="0 0 24 24" class="size-4 fill-current" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
        </button>
      </div>
    </div>

    <!-- popovers: one open at a time, anchored under their trigger (a full-width sheet under the bar on a phone) -->
    <div v-if="open" ref="popEl" class="wt-pop" :class="compact ? 'wt-pop--sheet' : ''" :style="panelStyle" role="dialog" :aria-label="popLabel" :data-test-rankings-pop="open">
      <template v-if="pickGroup">
        <input
          ref="searchEl"
          v-model="query"
          type="search"
          class="input input-bordered input-sm w-full"
          :placeholder="pickGroup === 'main' ? 'Find a main DPS' : 'Find a resonator'"
          autocomplete="off"
          data-test-rankings-chip-search
          @keydown.enter.prevent="pickFirst" />
        <p class="mt-1.5 px-1 text-xs opacity-60" data-test-rankings-pick-hint>{{ pickHint }}</p>
        <div class="mt-1 max-h-72 overflow-y-auto overscroll-contain">
          <p v-if="!roster.length" class="px-2 py-3 text-xs opacity-60">Loading Riley's roster…</p>
          <p v-else-if="!sections.length" class="px-2 py-3 text-xs opacity-60">No resonator matches “{{ query }}”.</p>
          <template v-for="s in sections" :key="s.label">
            <div class="px-2 pb-1 pt-2 text-xs font-semibold opacity-70">{{ s.label }}</div>
            <button
              v-for="o in s.options"
              :key="o.name"
              type="button"
              class="wt-opt"
              :class="{ 'wt-opt--on': inGroup(pickGroup, o.name) }"
              :aria-pressed="inGroup(pickGroup, o.name)"
              :data-test-rankings-chip-option="o.name"
              @click="pick(pickGroup, o.name)">
              <span class="wt-dot" :style="{ background: o.color }"></span>
              <span class="min-w-0 flex-1 truncate">{{ o.name }}</span>
              <span v-if="o.owned" class="badge badge-sm whitespace-nowrap tabular-nums" :class="o.section === 0 ? 'badge-primary badge-outline' : 'badge-ghost'" :title="o.assumed ? '4★ / Rover form you have not set up: everyone owns it, so it counts at S6' : `your ${o.name}: S${o.sequence}`" :data-test-rankings-chip-free="o.assumed ? '' : undefined">{{ o.assumed ? "free · S6" : `S${o.sequence}` }}</span>
              <span v-else class="text-[11px] opacity-50">{{ unreleasedNames.includes(o.name) ? "unreleased" : "not owned" }}</span>
              <svg v-if="inGroup(pickGroup, o.name)" viewBox="0 0 24 24" class="size-4 shrink-0 text-primary" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 12l5 5L20 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </template>
        </div>
      </template>

      <template v-else-if="open === 'info'">
        <p class="text-xs font-semibold">Your account</p>
        <p class="mt-1 text-xs tabular-nums opacity-80" data-test-rankings-account-summary>
          {{ account.summary.owned }} of {{ account.summary.characters }} set up · {{ account.summary.s6 }} at S6<template v-if="!account.summary.owned"> · equip a weapon on a resonator to count them as owned</template>
        </p>
        <p class="mt-1 text-xs opacity-60">{{ OWNED_NOTE }}</p>
        <label class="mt-2 flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" class="checkbox checkbox-primary checkbox-sm" :checked="ownedOnly" data-test-rankings-owned-only @change="setOwnedOnly(($event.target as HTMLInputElement).checked)" />
          <span>Teams I can field</span>
        </label>
      </template>

      <template v-else-if="open === 'menu'">
        <label class="flex flex-col gap-1 text-xs">
          <span class="opacity-70">Substats every row runs</span>
          <select class="select select-bordered select-sm w-full" :value="subsMode" :title="subsTitle" data-test-rankings-subs @change="setSubs(($event.target as HTMLSelectElement).value)">
            <option value="">Standard (ChemX32)</option>
            <option value="h">High investment</option>
            <option value="m">My builds (my substats)</option>
          </select>
          <span v-if="subsMode === 'm'" class="opacity-60" data-test-rankings-subs-hint>{{ wearersText }}</span>
          <span v-if="isMine" class="leading-snug opacity-75" data-test-rankings-basis>{{ rankingsMineNote(subsMode, true) }}</span>
        </label>
        <label v-if="unreleasedNames.length" class="wt-opt mt-2 cursor-pointer" :title="unreleasedTitle">
          <input type="checkbox" class="checkbox checkbox-primary checkbox-sm" :checked="showUnreleased" data-test-rankings-unreleased @change="setRankingsShowUnreleased(($event.target as HTMLInputElement).checked)" />
          <span class="flex-1">
            Unreleased resonators
            <span class="block text-xs opacity-70" data-test-rankings-unreleased-note>{{ unreleasedNote }}</span>
          </span>
        </label>
        <!-- "Only teams I can import" put the resonators the app lacks on his Without list. The only ones his list ever
             fields are the unreleased ones, and with the switch on that box would undo it: not offered beside the switch -->
        <label v-if="missingNames.length && !unreleasedNames.length" class="wt-opt mt-2" :class="importableLocked ? 'cursor-not-allowed' : 'cursor-pointer'" :title="importableTitle">
          <input type="checkbox" class="checkbox checkbox-primary checkbox-sm" :checked="importable" :disabled="importableLocked" data-test-rankings-importable @change="setImportable(($event.target as HTMLInputElement).checked)" />
          <span class="flex-1">
            Only teams I can import
            <span class="block text-xs opacity-70" data-test-rankings-importable-note>{{ importableNote }}</span>
          </span>
        </label>
        <div class="mt-2 grid gap-1">
          <button type="button" class="wt-opt" :disabled="syncing" :title="syncTitle" data-test-rankings-sync @click="sync">
            <span v-if="syncing" class="loading loading-spinner loading-xs"></span>
            <span class="flex-1">{{ syncing ? "Syncing…" : "Sync my teams" }} <span class="block text-xs opacity-60">re-import your wuwa_calc teams at your account</span></span>
          </button>
          <button v-if="undoRecord && !report" type="button" class="wt-opt" :title="undoTitle" data-test-rankings-sync-undo @click="undoSync">
            <span class="flex-1">Undo the last sync</span>
          </button>
          <button type="button" class="wt-opt" data-test-rankings-views @click="switchTo('views')">
            <span class="flex-1">Saved views</span>
            <span class="truncate text-xs opacity-60" data-test-rankings-views-current>{{ selectedView || views.length || "none" }}</span>
          </button>
          <button type="button" class="wt-opt" data-test-rankings-beta @click="switchTo('beta')">
            <span class="flex-1">How to read this table</span>
          </button>
          <RouterLink to="/my-rankings" class="wt-opt" data-test-rankings-menu-my-rankings @click="open = null">
            <span class="flex-1">My roster rankings <span class="block text-xs opacity-60">your resonators in this app's calculator</span></span>
            <span aria-hidden="true">›</span>
          </RouterLink>
          <a href="https://github.com/Riley31415/wuwa_calc" target="_blank" rel="noopener" class="wt-opt" data-test-rankings-menu-credit>
            <span class="flex-1">Engine by Riley31415 <span class="block text-xs opacity-60">wuwa_calc (ISC): engine, kits, rotations and solves</span></span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
      </template>

      <template v-else-if="open === 'views'">
        <p class="px-1 text-xs font-semibold">Saved views</p>
        <div class="mt-1 grid max-h-60 gap-0.5 overflow-y-auto">
          <button v-for="v in views" :key="v.name" type="button" class="wt-opt" :class="{ 'wt-opt--on': v.name === selectedView }" :data-test-rankings-view="v.name" @click="applyView(v.name)">
            <span class="min-w-0 flex-1 truncate">{{ v.name }}</span>
            <svg v-if="v.name === selectedView" viewBox="0 0 24 24" class="size-4 shrink-0 text-primary" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 12l5 5L20 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
          <p v-if="!views.length" class="px-1 py-1 text-xs opacity-60">None yet: a view remembers the tier, filters and compares on screen under a name.</p>
        </div>
        <div class="mt-2 border-t border-base-300 pt-2">
          <form v-if="saving" class="flex items-center gap-1" @submit.prevent="saveView">
            <input ref="nameEl" v-model="newName" type="text" class="input input-bordered input-sm min-w-0 flex-1" placeholder="name this view" data-test-rankings-view-name @keydown.escape.prevent="saving = false" />
            <button type="submit" class="btn btn-primary btn-sm" :disabled="!newName.trim()" data-test-rankings-view-save>Save</button>
          </form>
          <button v-else type="button" class="wt-opt" title="remember the current tier, filters and compares under a name" data-test-rankings-view-new @click="startSave">
            <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round" /></svg>
            <span class="flex-1">Save current view…</span>
          </button>
          <button v-if="selectedView && !saving" type="button" class="wt-opt text-error" title="forget this saved view" data-test-rankings-view-forget @click="forgetView">
            <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 7h14M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <span class="min-w-0 flex-1 truncate">Forget “{{ selectedView }}”</span>
          </button>
        </div>
      </template>

      <template v-else-if="open === 'beta'">
        <div class="flex items-center gap-2">
          <p class="text-sm font-semibold">How to read this table</p>
        </div>
        <ul class="wt-howto mt-2 grid gap-1.5 text-xs leading-relaxed" data-test-rankings-howto>
          <li><b>Avg damage / rotation</b> (Riley's Team Avg DPR) is the damage of one rotation, averaged over the 4 rotations of wuwa_calc's fight (the opening one and three loops). It does not account for how long a rotation takes (the small grey "loop" figure beside it); Numbers in Riley's Settings box (on a phone, the DPR · DPS switch over the cards) ranks by DPS instead: team damage per second, the 4 rotations' damage over the seconds they take.</li>
          <li><b>% of top</b> is each team's figure (DPR or DPS, whichever the team column reads) as a share of the best row listed, shaded from neutral to the accent colour. Click a row's figure to measure every team against that one.</li>
          <li v-if="isMine" data-test-rankings-basis-why><b>Why another page shows another figure</b>: {{ rankingsMineNote(subsMode) }}</li>
          <li><b>My account</b> runs every member at the sequence, weapon and refinement you set up in the calculator; <b>Riley's tiers</b> run everyone at one investment level.</li>
          <li><b>Main DPS · With (sub) · Without</b> filter the teams: Main DPS lists the teams a resonator leads, With (sub) the teams they join beside another main DPS, Without hides them in any role. A name in the table opens its own menu: show or hide its teams, compare its sequences, weapons and echoes.</li>
          <li>On a phone each team is a card: the main DPS first, each member's sequence and weapon rank (R0 = no signature weapon) and, under Riley's tiers, whether your account reaches it (✓, "you S2", "no sig", "not owned"). A team's rotation shows the same for its members, with their weapon and whether they have a build.</li>
          <li>Target: a level 100 enemy at 20% resistance; resonators level 90, skills level 10.</li>
          <li>All calculations are a beta and still change. The engine, kits, rotations and solves are by Riley31415 (<a href="https://github.com/Riley31415/wuwa_calc" target="_blank" rel="noopener" class="link">wuwa_calc</a>); engine bugs reach Riley on Discord, @rileyy._.</li>
        </ul>
      </template>
    </div>
  </div>
  <!-- a typed-in or old link to a team with an unreleased member: the table opens instead, said in words (controller.ts route) -->
  <div v-if="refusedLink" role="status" class="flex items-start gap-2 border-b border-base-300 bg-base-200 px-2 py-1.5 text-xs leading-snug" data-test-rankings-refused-link>
    <span class="min-w-0 flex-1">{{ refusedLink }}</span>
    <button type="button" class="btn btn-ghost btn-xs min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0" aria-label="Close this note" data-test-rankings-refused-link-close @click="closeRefusedLink">Close</button>
  </div>
  <!-- the report never takes the list's place: capped at 45 % of the screen and scrolling inside, Close and Undo in a
       header that stays put, the per-team lines behind Show details -->
  <div v-if="report" class="wt-sync-report border-b border-base-300 bg-base-200/60 text-sm" data-test-rankings-sync-report>
    <div class="wt-sync-report__head flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5">
      <span class="font-semibold">Sync my teams</span>
      <span class="text-xs opacity-70" data-test-rankings-sync-summary>
        <template v-if="undone">Undone: <template v-if="undone.restored || !undone.loops">{{ undone.restored }} team{{ undone.restored === 1 ? "" : "s" }} put back</template><template v-if="undone.loops">{{ undone.restored ? " · " : "" }}{{ plural(undone.loops, "rotation time") }} taken out</template><template v-if="undone.kept.length"> · {{ undone.kept.map((k) => `${k.name} ${k.why}`).join(" · ") }}</template></template>
        <template v-else>at your account, {{ spreadLabel(report.subs) }} · {{ report.updated }} updated · {{ report.unchanged }} unchanged · {{ report.skipped }} left alone<template v-if="durations?.fills.length"> · {{ plural(durations.fills.length, "rotation time") }} added</template><template v-if="report.failed"> · {{ report.failed }} failed</template></template>
      </span>
      <span v-if="syncError" class="text-xs text-error">{{ syncError }}</span>
      <div class="ml-auto flex items-center gap-1">
        <button v-if="undoRecord" type="button" class="btn btn-ghost btn-xs border-base-300" :title="undoTitle" data-test-rankings-sync-undo @click="undoSync">Undo</button>
        <button v-if="report.teams.length && !undone" type="button" class="btn btn-ghost btn-xs" :aria-expanded="showDetails" data-test-rankings-sync-details @click="showDetails = !showDetails">{{ showDetails ? "Hide details" : "Show details" }}</button>
        <button type="button" class="btn btn-ghost btn-xs" data-test-rankings-sync-close @click="closeReport">Close</button>
      </div>
    </div>
    <p v-show="showDetails && !undone && spreadOf(report.subs) !== 'mine'" class="px-3 pb-1 text-xs opacity-80" data-test-rankings-sync-why>
      Why do these differ from Energy check and Rotation? Those run the echoes you wear, sets and main stats included; this sync ran {{ spreadSentence(report.subs) }}. Pick My builds under Substats to sync on your own substats.
    </p>
    <p v-if="durations && (durations.fills.length || durations.gaps.length) && !undone" v-show="showDetails" class="px-3 pb-1 text-xs opacity-80" data-test-rankings-sync-loop-times>
      <template v-if="durations.fills.length">Rotation time added to {{ plural(durations.fills.length, "saved member loop") }} that had none ({{ loopTimesText(durations) }}), so the calculator's DPS divides by the team's loop. </template>
      <template v-if="durations.gaps.length">{{ plural(durations.gaps.length, "member loop") }} still {{ durations.gaps.length === 1 ? "has" : "have" }} no rotation time: no one synced team with the same three at the same tier to take it from.</template>
    </p>
    <ul v-show="showDetails && !undone" class="grid gap-2 px-3 pb-2" data-test-rankings-sync-list>
      <li v-for="t in report.teams" :key="t.id" class="flex flex-wrap items-start gap-x-2 gap-y-0.5" :data-test-rankings-sync-team="t.name" :data-test-rankings-sync-status="t.status">
        <span class="badge badge-xs mt-0.5" :class="badgeClass(t.status)">{{ t.status }}</span>
        <PresetNameLabel class="min-w-0 flex-1" :name="t.newName ?? t.name" :max-chips="2" />
        <span v-if="t.total" class="w-full pl-2 text-xs tabular-nums opacity-70" data-test-rankings-sync-figures>
          wuwa_calc at your account, {{ spreadLabel(report.subs) }}: <template v-if="t.dpr">{{ Math.round(t.dpr).toLocaleString() }} DPR · </template>{{ Math.round(t.total).toLocaleString() }} DPS
        </span>
        <span v-if="t.reason" class="w-full pl-2 text-xs opacity-70">{{ t.reason }}</span>
        <span v-if="t.deltas.length" class="w-full pl-2 text-xs opacity-80">
          actions:
          <template v-for="(d, i) in t.deltas.slice(0, 12)" :key="i">
            <span class="tabular-nums">{{ d.characterId ? getCharacterRosterDisplayName(d.characterId) + " · " : "" }}{{ humanKey(d.key) }}{{ d.mainEcho ? ` (${d.mainEcho})` : "" }}{{ d.stacks != null ? ` @${d.stacks}` : "" }} {{ d.from }}→{{ d.to }}</span><span v-if="i < Math.min(t.deltas.length, 12) - 1"> · </span>
          </template>
          <span v-if="t.deltas.length > 12"> · +{{ t.deltas.length - 12 }} more</span>
        </span>
        <span v-if="t.durationDelta" class="w-full pl-2 text-xs tabular-nums opacity-80" data-test-rankings-sync-duration>
          rotation time: {{ t.durationDelta.from == null ? "none" : `${t.durationDelta.from}s` }} → {{ t.durationDelta.to }}s
        </span>
        <span v-if="t.enemyDeltas.length" class="w-full pl-2 text-xs opacity-80" data-test-rankings-sync-enemy>
          enemy settings:
          <template v-for="(e, i) in t.enemyDeltas" :key="e.key">
            <span class="tabular-nums">{{ e.label }} {{ e.from }}→{{ e.to }}</span><span v-if="i < t.enemyDeltas.length - 1"> · </span>
          </template>
        </span>
        <span v-if="t.members.some((m) => m.nextLoopChange)" class="w-full pl-2 text-xs opacity-70" data-test-rankings-sync-breakpoints>
          loop changes:
          <template v-for="(m, i) in t.members.filter((m) => m.nextLoopChange)" :key="m.name">
            <span>{{ m.name }} S{{ m.sequence }} → S{{ m.nextLoopChange }}</span><span v-if="i < t.members.filter((m) => m.nextLoopChange).length - 1"> · </span>
          </template>
        </span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { VIEWS_KEY, changeViews, parseViews, storedViews, viewMatches, withView, withoutView, type SavedView } from "./savedViews";
import { followStorage } from "../storage/followStorage";
// Wuthering Tools+: the account-first controls above Riley's comparison page. Everything here is a
// URL-hash edit — his page owns the filter state and re-reads the hash (controller.ts
// onLocationChange) — so a saved view is just a named hash, and the chips are his own r= / x= filter.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import type { AccountState } from "../account/accountState";
import { getCharacterRosterDisplayName } from "../../characters/characters";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { useCharacterStore } from "../../stores/character";
import { useToast } from "../../composables/useToast";
import { useConfirm } from "../../composables/useConfirm";
import PresetNameLabel from "../display/PresetNameLabel.vue";
import WorkStatus from "../display/WorkStatus.vue";
import PageGroupTabs from "../ui/PageGroupTabs.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import RunStatus from "../ui/RunStatus.vue";
import SegControl from "../ui/SegControl.vue";
import { characterShortName } from "../display/names";
import { parsePresetName } from "../presets/presetName";
import { mineIntro } from "./basisText";
import { rankingsMineNote, spreadLabel, spreadOf, spreadSentence } from "../display/numberBasis";
import { legacyRoleHashNow, openTeamAt, rankingsDetail, rankingsRefusedLink, rankingsRoster, rankingsRun, rankingsSolving, rankingsShowUnreleased, rankingsUnreleasedNames, setRankingsShowUnreleased, syncMyTeams, toggleRankingsSearch } from "./controller";
import { markHandled, takeSyncRequest } from "../syncNotice/syncNotice";
import { notInApp } from "./importFromRankings";
import { appKeyOf } from "./rileyNames";
import { humanKey, isWuwaCalcTeam, type SyncReport, type SyncStatus, type TeamLike } from "./syncTeams";
import { mineSubs, rememberSubs, rememberTier } from "./tierMemory";
import { applySyncUndo, fillsToUndo, readSyncUndo, saveSyncUndo, settleSyncUndo, syncWithUndo, type SyncUndoOutcome, type SyncUndoRecord } from "./syncUndo";
import { planRotationDurations, readDurationUndo, revertRotationDurations, rotationsWithDurations, saveDurationUndo, type DurationFill, type DurationPlan } from "./rotationDurations";
import {
  chipGroups,
  compactName,
  hashText,
  importableMatters,
  importableOnly,
  namesNotInApp,
  pickerOptions,
  RILEY_TIERS,
  withImportableOnly,
  withResonatorFilter,
  type ChipGroup,
  type OwnedInfo,
  type PickerOption,
} from "./filterChips";

const props = defineProps<{ account: AccountState; builtCount?: number }>();
const route = useRoute();
/** the line a refused team link reads (controller.ts `UNRELEASED_LINK_TEXT`) */
const refusedLink = rankingsRefusedLink;
const closeRefusedLink = (): void => {
  rankingsRefusedLink.value = null;
};
const router = useRouter();

// ---- "Unreleased resonators" (unreleased.ts, 2026-12-02): the resonators his list fields ahead of their release.
// Off, their teams are on no list; on, they are listed, and at My account those resonators count as owned
const showUnreleased = rankingsShowUnreleased;
const unreleasedNames = rankingsUnreleasedNames;
const listOf = (names: readonly string[]): string => (names.length > 2 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join(" and "));
const unreleasedNote = computed(() => {
  const who = listOf(unreleasedNames.value);
  const many = unreleasedNames.value.length > 1;
  if (!showUnreleased.value) return `list the teams with ${who}, who ${many ? "are" : "is"} in Riley's list ahead of ${many ? "their" : "the"} release`;
  const teams = `${many ? "Their" : "Such"} teams can be read, not imported`;
  return isMine.value
    ? `${who}: counted as owned at your account, at S0 with ${many ? "their" : "the"} signature weapon at R1, so "Teams I can field" lists ${many ? "their" : "such"} teams beside yours. ${teams}`
    : `${who}. ${teams}`;
});
const unreleasedTitle = computed(() => `list teams with a resonator the game has not released yet (${listOf(unreleasedNames.value)}), from Riley's own kits for them: figures can change before release`);

/** the saved views as they were before Riley's 87afee7 roles rewrote them (see stopViewRoles), kept once */
const VIEWS_BEFORE_ROLES_KEY = "wtplus:rankings:views:beforeRoles";
const OWNED_NOTE = "A resonator counts as owned once they have a weapon equipped in the calculator; 4★ resonators and Rover forms always count, at S6.";

const params = computed(() => new URLSearchParams((route.hash ?? "").replace(/^#/, "")));
const isMine = computed(() => params.value.get("tc") === "mine");
const ownedOnly = computed(() => params.value.get("own") !== "0");
// the spread every row wears (Riley's substats compare shows all three side by side; this runs one for everyone)
const subsMode = computed(() => params.value.get("sb") ?? "");
const subsTitle = "the substat spread every row runs: Riley's ChemX32 default, Riley's High Invest spread for every member, or the substats of the echoes each resonator has equipped in the app";
const builtCount = computed(() => props.builtCount ?? 0);
/** who "my substats" speaks for: a resonator without echoes runs the standard substats */
const wearersText = computed(() => `${builtCount.value} resonator${builtCount.value === 1 ? " wears" : "s wear"} echoes, the rest run standard substats.`);
function setSubs(code: string): void {
  const p = new URLSearchParams(params.value);
  if (code === "h" || code === "m") p.set("sb", code);
  else p.delete("sb");
  if (isMine.value) rememberSubs(code);
  void apply(p);
}
const summaryText = computed(() => `${props.account.summary.owned} of ${props.account.summary.characters} set up · ${props.account.summary.s6} at S6`);
const mineTitle = computed(() => `every resonator at the sequence, weapon and refinement you have set up (${props.account.summary.owned} characters)`);

// ---- one layout per width: below 768 px (where Riley's aside becomes a bottom sheet) the bar folds into
// two rows: the state control + a menu, then the chips
const compact = ref(false);
let media: MediaQueryList | null = null;
const onMedia = (): void => {
  compact.value = !!media?.matches;
  open.value = null;
};

/** the team open on a desktop (its members, the main DPS first); a phone's bar is one row already */
const team = computed(() => (compact.value ? null : rankingsDetail.value));
const teamTitle = ([main, ...rest]: ReadonlyArray<{ name: string }>): string => `${main?.name ?? ""} · ${rest.map((m) => m.name).join(" + ")}`;
// a panel of the list's (a picker, the views) does not stay open over the team
watch(() => !!team.value, () => (open.value = null));

// ---- Riley's tiers: his Team Cost box (hidden in skittle-theme.css) through the same hash parameter
const KNOWN_TIERS = new Set(RILEY_TIERS.map((t) => t.code));
const tierCode = computed(() => {
  const code = params.value.get("tc") ?? "";
  return KNOWN_TIERS.has(code) ? code : "";
});
const tierTitle = computed(() => RILEY_TIERS.find((t) => t.code === tierCode.value)?.title ?? "");
/** the tier "Riley's tiers" goes back to after a visit to My account */
let lastTier = "";
function setTier(code: string): void {
  const p = new URLSearchParams(params.value);
  if (code) p.set("tc", code);
  else p.delete("tc");
  p.delete("own");
  // the spread picked at My account stays there: Riley's tiers are everyone on the same substats
  if (isMine.value) p.delete("sb");
  lastTier = code;
  rememberTier(code);
  void apply(p);
}

const views = ref<SavedView[]>(storedViews() ?? []);
// another tab saved or forgot one: this one's menu shows it too
followStorage(VIEWS_KEY, (raw) => {
  views.value = parseViews(raw);
});
// a view saved before Riley's 87afee7 roles (`r=Cartethyia`, `x=Lily`) is rewritten in his roles once, in storage, as
// soon as his team list is loaded (roleLinks.ts: the rule needs to know who leads a team); a rewritten view reads as
// itself after, so this writes nothing on a later load
const stopViewRoles = watch(rankingsRoster, (list) => {
  if (!list.length) return;
  queueMicrotask(() => stopViewRoles());
  if (views.value.some((v) => v.hash !== legacyRoleHashNow(v.hash))) {
    // the list as it was, kept once: the rewrite cannot be undone otherwise, and a mistake of the rule would lose the view
    try {
      const raw = localStorage.getItem(VIEWS_KEY);
      if (raw && localStorage.getItem(VIEWS_BEFORE_ROLES_KEY) === null) localStorage.setItem(VIEWS_BEFORE_ROLES_KEY, raw);
    } catch {
      /* no storage, or full: the rewrite goes ahead, as the view would open in the nearest table anyway */
    }
    views.value = changeViews((stored) => stored.map((v) => ({ ...v, hash: legacyRoleHashNow(v.hash) })), views.value);
  }
}, { immediate: true });
/** the current hash, without the detail page's own team parameter */
function currentHash(): string {
  const p = new URLSearchParams(params.value);
  p.delete("team");
  const text = hashText(p);
  return text ? `#${text}` : "";
}
/** the saved view on screen (savedViews.ts: parameter order, a team page's own, and a view saved before Riley's level
 *  filters, which the page settles as it opens it) */
const selectedView = computed(() => {
  const now = currentHash();
  return views.value.find((v) => viewMatches(v.hash, now))?.name ?? "";
});

async function go(p: URLSearchParams): Promise<void> {
  p.delete("team");
  const text = hashText(p);
  await router.replace({ path: route.path, hash: text ? `#${text}` : "" });
}
/** A tier or a spread picked: the table's filters, and where a team is open its three solved again at them. */
async function apply(p: URLSearchParams): Promise<void> {
  if (rankingsDetail.value) {
    const table = new URLSearchParams(p);
    for (const own of ["t", "team"]) table.delete(own);
    const text = hashText(table);
    if (await openTeamAt(text ? `#${text}` : "")) return;
  }
  await go(p);
}
function setMine(on: boolean): void {
  if (!on) {
    if (isMine.value) setTier(lastTier);
    return;
  }
  const p = new URLSearchParams(params.value);
  p.set("tc", "mine");
  const subs = mineSubs(builtCount.value);
  if (subs) p.set("sb", subs);
  else p.delete("sb");
  rememberTier("mine");
  void apply(p);
}
function setOwnedOnly(on: boolean): void {
  const p = new URLSearchParams(params.value);
  if (on) p.delete("own");
  else p.set("own", "0");
  void go(p);
}

// ---- Main DPS / With / Without chips (filterChips.ts)
const roster = rankingsRoster;
const CHIP_GROUPS: ReadonlyArray<{ id: ChipGroup; label: string; title: string }> = [
  { id: "main", label: "Main DPS", title: "teams these resonators lead as the main DPS" },
  { id: "with", label: "With (sub)", title: "teams that field these resonators as a sub or support, beside another main DPS (Riley's \"sub\")" },
  { id: "without", label: "Without", title: "hide every team fielding these resonators, as main DPS or not" },
];
// the link names each resonator's role (Riley's 87afee7: m= main DPS, r= sub, xm= / xr= hidden), so the groups are
// read off it
const groups = computed(() => chipGroups(params.value, roster.value));
const chipCount = computed(() => groups.value.main.length + groups.value.with.length + groups.value.without.length);
const colors = computed(() => new Map(roster.value.flatMap((r) => [[r.name, r.color], [compactName(r.name), r.color]] as const)));
const colorOf = (name: string): string => colors.value.get(name) ?? "oklch(var(--bc) / 0.4)";
const inGroup = (g: ChipGroup, name: string): boolean => groups.value[g].includes(name);
const accountByRiley = computed(() => {
  const m = new Map<string, OwnedInfo>();
  for (const c of Object.values(props.account.characters)) m.set(c.rileyName, { owned: c.owned, sequence: c.sequence });
  return m;
});
function setName(name: string, group: ChipGroup | null): void {
  void go(withResonatorFilter(params.value, name, group, roster.value));
}
function pick(group: ChipGroup, name: string): void {
  setName(name, inGroup(group, name) ? null : group);
}
const removeName = (name: string): void => setName(name, null);
// ---- "Only teams I can import" (opt-in, default off): every resonator this app has no character for (Lily before 3.8; none today, so the option is hidden) goes into
// his own Without list, so the table drops their teams; a saved view and a shared link carry it as x=
const missingNames = computed(() => namesNotInApp(roster.value, (name) => !notInApp([appKeyOf(name)]).length));
const importable = computed(() => importableOnly(params.value, roster.value, missingNames.value));
/** off at My account with "Teams I can field" on: teams with a resonator the app lacks never show there anyway */
const importableUseful = computed(() => importableMatters(missingNames.value, roster.value, { mine: isMine.value, ownedOnly: ownedOnly.value }));
/** greyed out only while it is off: turned on under a Riley tier, x= stays in the link when the player switches to My
 *  account, and the same box has to be able to take it off there */
const importableLocked = computed(() => !importableUseful.value && !importable.value);
const importableNote = computed(() =>
  importableUseful.value
    ? `hides teams with ${missingNames.value.join(", ")}, not in this app yet`
    : `no effect here: with "Teams I can field" on, teams with ${missingNames.value.join(", ")} never show at your account`,
);
const importableTitle = computed(() =>
  importableUseful.value
    ? `hide teams with a resonator this app does not have yet (${missingNames.value.join(", ")}): what is left can be imported into Teams`
    : importableNote.value,
);
function setImportable(on: boolean): void {
  void go(withImportableOnly(params.value, roster.value, missingNames.value, on));
}
function clearChips(): void {
  const p = new URLSearchParams(params.value);
  for (const key of ["m", "r", "xm", "xr", "x", "rl"]) p.delete(key);
  void go(p);
}

/** the header's state: working (how many of how many, once rows land) or done, and how many teams are listed */
const run = rankingsRun;
const solving = rankingsSolving;
const STATES = computed(() => [
  { value: true, label: "My account", title: mineTitle.value, attrs: { "data-test-rankings-mine": "" } },
  { value: false, label: "Riley's tiers", title: "Every team at one level of sequences and weapons", attrs: { "data-test-rankings-riley": "" } },
]);

// ---- popovers: one open at a time; anchored under the trigger on desktop, a sheet under the bar on a phone
const open = ref<string | null>(null);
const POP_LABELS: Record<string, string> = { info: "Your account", menu: "More", views: "Saved views", beta: "How to read this table" };
const popLabel = computed(() => (open.value ? (POP_LABELS[open.value] ?? CHIP_GROUPS.find((g) => `pick-${g.id}` === open.value)?.title ?? "Options") : undefined));
/** what opened the panel: Escape gives the keyboard back to it (a11y-04) */
let opener: HTMLElement | null = null;
const query = ref("");
const barEl = ref<HTMLElement | null>(null);
const searchEl = ref<HTMLInputElement | null>(null);
const nameEl = ref<HTMLInputElement | null>(null);
const anchor = ref({ left: 0, right: 0, top: 0, width: 0 });
function toggle(name: string, ev?: Event): void {
  if (open.value === name) {
    open.value = null;
    return;
  }
  const trigger = ev?.currentTarget as HTMLElement | null;
  if (trigger && barEl.value) {
    const b = barEl.value.getBoundingClientRect();
    const t = trigger.getBoundingClientRect();
    anchor.value = { left: t.left - b.left, right: b.right - t.right, top: t.bottom - b.top, width: b.width };
  }
  opener = trigger;
  open.value = name;
  query.value = "";
  saving.value = false;
  if (name.startsWith("pick-") && !compact.value) void nextTick(() => searchEl.value?.focus({ preventScroll: true }));
}
/** from the phone menu to one of its panels, which keep the menu's place */
function switchTo(name: string): void {
  open.value = name;
  saving.value = false;
}
const PANEL_W = 320;
const panelStyle = computed((): Record<string, string> => {
  if (compact.value) return {};
  const a = anchor.value;
  const top = `${Math.round(a.top + 4)}px`;
  // right-hand triggers open leftwards; everything stays inside the bar
  if (a.left + PANEL_W > a.width - 8) return { top, right: `${Math.max(8, Math.round(a.right))}px` };
  return { top, left: `${Math.max(8, Math.round(a.left))}px` };
});
const pickGroup = computed((): ChipGroup | null => (open.value?.startsWith("pick-") ? (open.value.slice(5) as ChipGroup) : null));
const pickHint = computed(() =>
  pickGroup.value === "main"
    ? "Teams led by the resonators you pick. Your S6 resonators first."
    : pickGroup.value === "with"
      ? "Teams the resonators you pick join as a sub: a teammate beside another main DPS, not the one leading. Your S6 resonators first."
      : "Teams fielding any resonator you pick are hidden.",
);
const sections = computed((): Array<{ label: string; options: PickerOption[] }> => {
  if (!pickGroup.value) return [];
  const q = query.value.trim().toLowerCase();
  const options = pickerOptions(roster.value, accountByRiley.value, pickGroup.value).filter((o) => !q || o.name.toLowerCase().includes(q));
  const group = pickGroup.value;
  const chosen = options.filter((o) => inGroup(group, o.name));
  const rest = options.filter((o) => !inGroup(group, o.name));
  const LABELS = ["Yours at S6", "Yours", "Not owned"];
  return [
    { label: "Picked", options: chosen },
    ...[0, 1, 2].map((s) => ({ label: LABELS[s]!, options: rest.filter((o) => o.section === s) })),
  ].filter((s) => s.options.length);
});
function pickFirst(): void {
  const first = sections.value[0]?.options[0];
  if (first && pickGroup.value) {
    pick(pickGroup.value, first.name);
    query.value = "";
  }
}
/** a press anywhere but the open panel or its own trigger (which toggles it) closes it */
const popEl = ref<HTMLElement | null>(null);
const onPointerDown = (e: PointerEvent): void => {
  if (!open.value) return;
  const target = e.target as Element | null;
  if (popEl.value?.contains(target)) return;
  if (target?.closest?.('[data-test-rankings-account-bar] [aria-expanded="true"]')) return;
  open.value = null;
};
const onKeydown = (e: KeyboardEvent): void => {
  if (e.key !== "Escape" || !open.value) return;
  open.value = null;
  const back = opener;
  // after the panel is gone: a control inside it held the focus until now
  void nextTick(() => back?.isConnected && back.focus({ preventScroll: true }));
};
onMounted(() => {
  askedToSync(); // Wuthering Tools+ sync notice
  media = window.matchMedia("(max-width: 767px)");
  compact.value = media.matches;
  media.addEventListener("change", onMedia);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("keydown", onKeydown);
});
onBeforeUnmount(() => {
  media?.removeEventListener("change", onMedia);
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.removeEventListener("keydown", onKeydown);
});

// ---- Sync my teams: every saved wuwa_calc team re-imported at the account's own state, in place. It asks first
// (phones have no tooltips to explain it) and keeps an Undo for the last sync (syncUndo.ts, /build-team's pattern).
const teamStore = useTeamRotationsStore();
const { teams } = storeToRefs(teamStore) as unknown as { teams: { value: TeamLike[] } };
const { confirm } = useConfirm();
const syncing = ref(false);
const report = ref<SyncReport | null>(null);
const syncError = ref<string | null>(null);
const showDetails = ref(false);
/** The last sync's Undo. One still pending was cut short (the tab closed part-way): settled here from what it left. */
function storedSyncUndo(): SyncUndoRecord | null {
  const rec = readSyncUndo();
  if (!rec?.pending) return rec;
  const settled = settleSyncUndo(rec, (teams.value ?? []) as TeamLike[]);
  saveSyncUndo(settled);
  return settled;
}
const undoRecord = ref<SyncUndoRecord | null>(storedSyncUndo());
const undone = ref<{ restored: number; kept: SyncUndoOutcome["kept"]; loops: number } | null>(null);
const syncTitle = "re-import every saved wuwa_calc team (imports and presets) at your account's sequences, weapons and refinements, updating each in place; your own teams are left alone";
const undoTitle = "put the teams the last sync rewrote back as they were and take out the rotation times it added (a team you edited since stays as it is)";
const badgeClass = (s: SyncStatus): string => (s === "updated" ? "badge-primary" : s === "unchanged" ? "badge-ghost" : s === "failed" ? "badge-error" : "badge-outline");
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
async function sync(): Promise<void> {
  if (syncing.value) return;
  open.value = null;
  const { showToast } = useToast();
  const list = (teams.value ?? []) as TeamLike[];
  const ours = list.filter(isWuwaCalcTeam);
  if (!ours.length) {
    showToast("No wuwa_calc team to sync yet: import one from a team's rotation page, or add a wuwa_calc preset under Teams.", "info", 7000);
    return;
  }
  const yours = list.length - ours.length;
  const ok = await confirm(
    `Bring ${plural(ours.length, "team")} up to date with your account, on ${spreadLabel(subsMode.value)}?` +
      ` Changes you made to ${ours.length === 1 ? "its" : "their"} actions, rotation time or enemy settings are replaced.${yours ? ` ${plural(yours, "team")} you named ${yours === 1 ? "is" : "are"} left alone.` : ""} You can undo it afterwards.`,
    {
      title: "Sync my teams",
      items: ours.slice(0, 8).map((t) => parsePresetName(t.name).title || t.name).concat(ours.length > 8 ? [`+${ours.length - 8} more`] : []),
      confirmLabel: `Sync ${plural(ours.length, "team")}`,
    },
  );
  if (!ok) return;
  syncing.value = true;
  syncError.value = null;
  undone.value = null;
  showDetails.value = false;
  undoRecord.value = null; // an Undo of the last sync while this one writes would put back the wrong teams
  try {
    // the teams as they are now, not as the question found them: another tab may have changed one meanwhile, and the
    // Undo would put its old members back (2026-11-08 hunt L2)
    const snapshot: TeamLike[] = JSON.parse(JSON.stringify(teams.value ?? []));
    const run = await syncWithUndo(snapshot, () => syncMyTeams(snapshot), () => JSON.parse(JSON.stringify(teams.value ?? [])));
    report.value = run.report;
    markHandled(); // the sync notice (src/sim/syncNotice) is handled at this engine
    let rec = run.undo;
    let kept = !rec || run.stored;
    // a sync that rewrote no team keeps the last one's Undo, with the times that one filled (a cut one's are not known)
    const filled = fillLoopTimes(run.after, run.carried && !rec?.cut ? undoFills(rec!) : []);
    durations.value = filled.plan;
    if (filled.plan.fills.length && (!rec || rec.cut)) {
      // the confirm promises an Undo: a sync that rewrote no team but filled loop times gets one too, with no team in
      // it (or the carried one, which now knows its times)
      rec = rec ? { ...rec, cut: undefined } : { v: 1, at: new Date().toISOString(), before: [], after: {} };
      kept = saveSyncUndo(rec);
    }
    undoRecord.value = rec;
    memoryFills = rec ? { at: rec.at, fills: filled.fills } : null;
    if (rec && (!kept || !filled.stored)) showToast("Synced. Undo sync lasts this visit only: this browser's storage is full and refused to keep it. Delete some versions in Build history to make room.", "warning", 9000);
    // the report under the bar is the outcome; a success toast only covered its Close button
  } catch (err) {
    undoRecord.value = readSyncUndo();
    syncError.value = err instanceof Error ? err.message : String(err);
    report.value ??= { at: new Date().toISOString(), cost: "mine", teams: [], updated: 0, unchanged: 0, skipped: 0, failed: 0 };
    showToast(syncError.value, "error", 8000);
  } finally {
    syncing.value = false;
  }
}
/** The sync notice's button (src/sim/syncNotice) lands here with ?sync=1: ask the Sync question once Riley's modules are
 *  in (the roster fills then), and take the request off the address so a reload or Back does not ask again. */
function askedToSync(): void {
  const rest = takeSyncRequest(route.query);
  if (!rest) return;
  void router.replace({ path: route.path, query: rest, hash: route.hash });
  if (rankingsRoster.value.length) return void sync();
  const stop = watch(rankingsRoster, (list) => {
    if (!list.length) return;
    stop();
    void sync();
  });
}
async function undoSync(): Promise<void> {
  const rec = undoRecord.value;
  if (!rec) return;
  open.value = null;
  // asks first, as /build-team's Undo does: the record outlives a reload, so the tap can come long after the sync
  const n = rec.before.length;
  const fills = undoFills(rec);
  const loops = fills.length;
  const loopTimes = plural(loops, "rotation time");
  const ok = await confirm(
    n
      ? `Put ${plural(n, "team")} back as ${n === 1 ? "it was" : "they were"} before the last sync? A team you edited since the sync stays as it is.${loops ? ` The ${loopTimes} it added to your member loops ${loops === 1 ? "comes" : "come"} back out too.` : ""}`
      : `Take the ${loopTimes} the last sync added back out of your member loops? It rewrote no team, and a time you changed since stays as it is.`,
    {
      title: "Undo the last sync",
      items: rec.before.slice(0, 8).map((t) => parsePresetName(t.name).title || t.name).concat(n > 8 ? [`+${n - 8} more`] : []),
      confirmLabel: !n ? "Take out" : n === 1 ? "Put it back" : `Put ${n} back`,
    },
  );
  if (!ok || undoRecord.value !== rec) return;
  const out = applySyncUndo((teams.value ?? []) as TeamLike[], rec);
  const byId = new Map(out.teams.map((t) => [t.id, t]));
  (teamStore as unknown as { $patch: (fn: (s: { teams: TeamLike[] }) => void) => void }).$patch((state) => {
    for (const id of out.restored) {
      const i = state.teams.findIndex((t) => t.id === id);
      if (i >= 0) state.teams.splice(i, 1, byId.get(id)!);
    }
  });
  undoRecord.value = null;
  saveSyncUndo(null);
  undone.value = { restored: out.restored.length, kept: out.kept, loops: unfillLoopTimes(fillsToUndo(fills, rec, out)) };
  report.value ??= { at: rec.at, cost: "mine", teams: [], updated: 0, unchanged: 0, skipped: 0, failed: 0 };
}
function closeReport(): void {
  report.value = null;
  undone.value = null;
  durations.value = null;
}

// member loops saved from a wuwa_calc team before loops carried a rotation time (rotationDurations.ts): the sync gives
// them the synced team's seconds, and its Undo takes them back out
const characterStore = useCharacterStore();
const durations = ref<DurationPlan | null>(null);
/** this visit's filled times, for the record they belong to: what the browser refused to store is still here */
let memoryFills: { at: string; fills: DurationFill[] } | null = null;
/** The times an Undo takes out: none for a record cut short (it never reached them). */
const undoFills = (rec: SyncUndoRecord): DurationFill[] => (rec.cut ? [] : memoryFills?.at === rec.at ? memoryFills.fills : readDurationUndo());
/** Fills the times; `carry`: the last sync's, still this Undo's. `stored`: the Undo of the times reached the browser. */
function fillLoopTimes(after: TeamLike[], carry: readonly DurationFill[] = []): { plan: DurationPlan; fills: DurationFill[]; stored: boolean } {
  const chars = characterStore.characters as Record<string, any>;
  const plan = planRotationDurations(chars, after);
  for (const id of new Set(plan.fills.map((f) => f.characterId))) {
    characterStore.setCharacterRotations(id, rotationsWithDurations(chars[id]?.rotations ?? [], plan.fills.filter((f) => f.characterId === id)));
  }
  const fills = [...carry.filter((c) => !plan.fills.some((f) => f.characterId === c.characterId && f.rotationId === c.rotationId)), ...plan.fills];
  return { plan, fills, stored: saveDurationUndo(fills) };
}
const loopTimesText = (plan: DurationPlan): string =>
  plan.fills.slice(0, 4).map((f) => `${characterShortName(f.characterId)} ${f.to} s`).join(", ") + (plan.fills.length > 4 ? `, +${plan.fills.length - 4} more` : "");
/** Takes these filled times back out; how many it took (a time the player changed since stays). */
function unfillLoopTimes(fills: readonly DurationFill[]): number {
  const chars = characterStore.characters as Record<string, any>;
  let taken = 0;
  for (const id of new Set(fills.map((f) => f.characterId))) {
    if (!chars[id]) continue;
    const rotations: any[] = chars[id].rotations ?? [];
    const next = revertRotationDurations(rotations, fills.filter((f) => f.characterId === id));
    taken += next.filter((r, i) => r !== rotations[i]).length;
    characterStore.setCharacterRotations(id, next);
  }
  saveDurationUndo(null);
  memoryFills = null;
  return taken;
}

const saving = ref(false);
const newName = ref("");
function startSave(): void {
  newName.value = selectedView.value;
  saving.value = true;
  void nextTick(() => nameEl.value?.focus({ preventScroll: true }));
}
function saveView(): void {
  const name = newName.value.trim();
  if (!name) return;
  const hash = currentHash();
  views.value = changeViews(withView({ name, hash }), views.value);
  saving.value = false;
}
function applyView(name: string): void {
  const v = views.value.find((x) => x.name === name);
  if (!v) return;
  open.value = null;
  void router.replace({ path: route.path, hash: v.hash });
}
function forgetView(): void {
  const name = selectedView.value;
  if (!name) return;
  views.value = changeViews(withoutView(name), views.value);
}
</script>

<style scoped>
@media (max-width: 767px) {
  .wt-sync-report .btn-xs {
    min-height: var(--plus-tap);
  }
}
.wt-chip-add--on {
  color: oklch(var(--p));
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.6);
}
.wt-sync-report {
  max-height: 45dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  flex: none;
}
.wt-sync-report__head {
  position: sticky;
  top: 0;
  z-index: 1;
  background: oklch(var(--b2));
}
.wt-dot {
  width: 0.5rem;
  height: 0.5rem;
  flex: none;
  border-radius: 9999px;
  box-shadow: 0 0 0 1px oklch(var(--bc) / 0.15);
}
.wt-chip {
  display: inline-flex;
  max-width: 11rem;
  align-items: center;
  gap: 0.35rem;
  height: 1.5rem;
  padding: 0 0.5rem;
  border: 1px solid oklch(var(--bc) / 0.14);
  border-radius: 9999px;
  background: oklch(var(--b2));
  color: oklch(var(--bc));
  font-size: 0.75rem;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}
.wt-chip:hover {
  border-color: oklch(var(--bc) / 0.3);
  background: oklch(var(--b3));
}
.wt-chip--out {
  border-style: dashed;
  color: oklch(var(--bc) / 0.75);
}
.wt-chip--out .truncate {
  text-decoration: line-through;
  text-decoration-color: oklch(var(--bc) / 0.45);
}
.wt-chips {
  scrollbar-width: none;
}
/* a phone's chip strip scrolls sideways: its far end fades out rather than cutting a button in half */
/* two rows in 112 px at 130 % text: the switch keeps its 44 px, its frame and the bar's edges give the rest */
.wt-account-bar.wt-account-bar--compact {
  padding-block: 0.25rem 0.35rem;
}
.wt-account-bar--compact .wt-state.plus-seg {
  padding-block: 1px;
}
.wt-account-bar--compact .wt-chips {
  -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 1.25rem), transparent);
  mask-image: linear-gradient(to right, #000 calc(100% - 1.25rem), transparent);
  padding-right: 1rem;
}
.wt-chips::-webkit-scrollbar {
  display: none;
}
/* An open panel stands over Riley's page. The bar is a layer at 30, so a panel's own 40 counts only inside the bar:
   with his filter column stacked above the table (a window too narrow to fit it beside the table, such as 1,257 px)
   that column is a sticky layer at 41 (skittle-theme.css), and its Settings box and search drew over the Main DPS /
   With / Without pickers and the bar's other panels. While a panel is open the bar rises over his layers (the column
   41, the pinned heading 40, the pinned log bar 42, a cell's handle 43) and stays under the app's own (45 and up). */
.wt-account-bar--open {
  z-index: 44;
}
.wt-pop {
  position: absolute;
  z-index: 40;
  width: 20rem;
  max-width: calc(100% - 1rem);
  padding: 0.6rem;
  border: 1px solid oklch(var(--bc) / 0.1);
  border-radius: var(--rounded-box, 0.75rem);
  background: oklch(var(--b2));
  color: oklch(var(--bc));
  box-shadow: 0 18px 40px -16px oklch(0 0 0 / 0.45);
}
.wt-pop {
  max-height: min(70vh, 36rem);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.wt-pop--sheet {
  top: calc(100% + 0.25rem);
  left: 0.5rem;
  right: 0.5rem;
  width: auto;
  max-width: none;
}
.wt-opt {
  display: flex;
  width: 100%;
  min-height: 2rem;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.5rem;
  border-radius: var(--rounded-btn, 0.5rem);
  font-size: 0.8125rem;
  text-align: left;
}
.wt-opt:hover:not(:disabled) {
  background: oklch(var(--bc) / 0.07);
}
.wt-opt:disabled {
  opacity: 0.6;
}
.wt-opt--on {
  background: oklch(var(--p) / 0.1);
}
.wt-howto li {
  padding-left: 0.75rem;
  position: relative;
  color: oklch(var(--bc) / 0.82);
}
.wt-howto li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0.55em;
  width: 0.3rem;
  height: 0.3rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.35);
}
.wt-howto b {
  color: oklch(var(--bc));
  font-weight: 600;
}
/* The header stands where /account's and /my-rankings' stands: the shared page's gutter in from the page's edge and, on a
   screen wider than that page's column, in from the column's edge (ui.css `.plus-page`), so the switch between the three
   does not move under the pointer. The table keeps the whole width under it. */
.wt-account-bar {
  padding: 0.375rem 0.75rem 0.5rem;
}
.wt-rank-head,
.wt-account-bar:not(.wt-account-bar--compact) > .wt-bar-row {
  max-width: calc(var(--plus-page-max) - 2 * var(--plus-gutter));
  width: calc(100% + 1.5rem - 2 * var(--plus-gutter));
  margin-inline: auto;
}
/* a team open: its name and the two controls that act on it share a line, on the column the header stands on */
.wt-account-bar--team {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0 1.5rem;
  padding: 0.375rem max(var(--plus-gutter), calc((100% - var(--plus-page-max)) / 2 + var(--plus-gutter))) 0.5rem;
}
.wt-account-bar.wt-account-bar--team > :is(.wt-rank-head, .wt-bar-row) {
  width: auto;
  max-width: 100%;
  margin-inline: 0;
}
.wt-account-bar--team > .wt-rank-head {
  flex: 1 1 32rem;
}
.wt-account-bar--team > .wt-bar-row {
  margin-bottom: 0.6rem;
}
.wt-rank-head {
  margin-block: calc(1.25rem - 0.375rem) 0.6rem;
  gap: 0.35rem 1rem;
}
.wt-rank-head :deep(.plus-head__text) {
  max-width: none;
}
/* a phone on its side is 915 px wide, so the bar is the desktop one: the page switch, the title and the line took three
   rows of the 412 px, and the teams started a screen further down (responsive-01's height rule in RankingsView.vue) */
@media (max-height: 520px) {
  .wt-rank-head {
    margin-top: 0;
  }
  .wt-rank-head :deep(.plus-head__nav),
  .wt-rank-head :deep(.plus-head__title),
  .wt-rank-head :deep(.plus-head__sub) {
    display: none;
  }
}
</style>
