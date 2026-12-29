/** How to drive the menu from the home row. Shown at the foot of every screen. */
export function KeyHint({ back = true }: { back?: boolean }) {
  return (
    <p class="key-hint">
      <span>
        <kbd>F</kbd> <kbd>J</kbd> move
      </span>
      <span>
        <kbd>Space</kbd> choose
      </span>
      {back && (
        <span>
          <kbd>Esc</kbd> back
        </span>
      )}
    </p>
  );
}
