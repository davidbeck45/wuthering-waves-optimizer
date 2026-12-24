// Wuthering Tools+ — the keyboard's place while Build my team works. The Run button leaves with its step and the place fell
// back to the top of the page: it goes to Cancel, then to the result's heading, or back to Run after a Cancel. Only for a
// run that was started from the button, and only while nothing else has it.
import { nextTick, watch, type Ref } from "vue";

type Place = Ref<HTMLElement | null>;

export function useRunFocus<P extends string>(phase: Ref<P>, steps: { busy: (phase: P) => boolean; back: P }, places: { run: Place; cancel: Place; result: Place }) {
  let carried = false;
  const give = async (to: () => HTMLElement | null): Promise<void> => {
    await nextTick();
    if (!document.activeElement || document.activeElement === document.body) to()?.focus({ preventScroll: true });
  };
  function moveToRun(): Promise<void> {
    carried = steps.busy(phase.value);
    return carried ? give(() => places.cancel.value) : Promise.resolve();
  }
  watch(phase, (now, was) => {
    if (!carried || !steps.busy(was) || steps.busy(now)) return;
    carried = false;
    void give(() => (now === "result" ? places.result.value : now === steps.back ? places.run.value : null));
  });
  return { moveToRun };
}
