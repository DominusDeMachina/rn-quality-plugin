---
name: rn-quality-accessibility
description: Use when a React Native app needs VoiceOver/TalkBack support, fails an accessibility audit, or has issues with `accessibilityRole`, `accessibilityLabel`, `accessibilityHint`, `accessibilityState`, `accessible` grouping, `allowFontScaling`, `maxFontSizeMultiplier`, `hitSlop`, touch target size, color contrast, `AccessibilityInfo.setAccessibilityFocus`, `announceForAccessibility`, `isReduceMotionEnabled`, `useReducedMotion`, or `eslint-plugin-react-native-a11y`. Makes screens usable with screen readers, font scaling, and motor/visual constraints, and wires a11y checks into lint and tests.
---

# React Native Accessibility

## When to use
The user needs the app to work with VoiceOver (iOS) or TalkBack (Android), is preparing for an accessibility audit or store/legal compliance (WCAG, ADA, EAA), reports that a screen reader reads list rows as five fragments, that buttons announce no role or label, that layouts break at large font sizes, or that animations ignore the system reduce-motion setting.

## What this skill does (single responsibility)
Audits and fixes accessibility in React Native: semantic props (role, label, hint, state, value), element grouping, touch target sizes, dynamic type, color contrast, screen-reader focus management, reduced motion, and lint/test enforcement. Out of scope: writing the component/unit test suites themselves ([[rn-quality-unit-testing]]), driving full device automation flows ([[rn-quality-e2e-testing]]), and whole-app audits that span security and delivery ([[rn-quality-full-app-review]]).

## Workflow
1. **Check versions and tooling.** Confirm `react-native` version in `package.json` (accessibility props are stable since 0.60+, but `aria-*` aliases need 0.71+). Check whether `react-native-reanimated` >= 3.6 is installed (`useReducedMotion` hook) and whether `eslint-plugin-react-native-a11y` and `@testing-library/react-native` are present.
2. **Audit interactive elements.** Every `Pressable`/`Touchable*` must have `accessibilityRole` (`button`, `link`, `switch`, `checkbox`, `adjustable`) and an `accessibilityLabel` that states what it does, not what it looks like (`"Add to cart"`, not `"Plus icon"`). Add `accessibilityHint` only when the outcome isn't obvious from the label. Reflect toggles and disabled states with `accessibilityState={{ checked, disabled, selected }}` and sliders/steppers with `accessibilityValue`.
3. **Group composite rows.** Wrap card/row layouts in a parent with `accessible={true}` plus one combined `accessibilityLabel` so VoiceOver/TalkBack reads one element instead of five fragments. Keep nested controls out of grouped containers (grouping hides children from the screen reader).
4. **Fix touch targets.** Ensure interactive areas are at least 44x44 pt (iOS HIG) / 48x48 dp (Android Material). For visually small icons, expand the touchable with padding or `hitSlop` rather than scaling the glyph.
5. **Support dynamic type.** Keep `allowFontScaling` on (the default). Test at iOS accessibility sizes (Settings > Accessibility > Display & Text Size > Larger Text) and Android Font size at max. Use flexible layouts (no fixed heights on text containers, `numberOfLines` only where truncation is acceptable). Apply `maxFontSizeMultiplier` (e.g. 1.5–2) only as a bounded escape hatch on layout-critical text like tab labels — never globally disable scaling.
6. **Check contrast and color reliance.** Verify text meets WCAG AA 4.5:1 (3:1 for large text) against its background with a contrast checker; never convey state by color alone — pair with icon, text, or `accessibilityState`.
7. **Manage focus on navigation and dynamic updates.** On modal open or screen change, move focus to the heading with `AccessibilityInfo.setAccessibilityFocus(findNodeHandle(ref))`. Announce toasts and validation errors with `AccessibilityInfo.announceForAccessibility(message)`. Set `accessibilityViewIsModal` (iOS) on modal containers so focus can't escape behind them.
8. **Respect reduced motion.** Gate decorative/parallax/auto-playing animations behind `AccessibilityInfo.isReduceMotionEnabled()` or Reanimated's `useReducedMotion()`; replace with fades or instant transitions.
9. **Test with real screen readers.** VoiceOver on a device (Settings > Accessibility > VoiceOver; use the rotor to navigate by headings/controls) and TalkBack on Android. Listen for: logical focus order, announced roles ("button"), actionable labels, and grouped rows reading as one element. The iOS Simulator's Accessibility Inspector helps but is not a substitute for on-device VoiceOver.
10. **Enforce in CI.** Add `eslint-plugin-react-native-a11y` (`plugin:react-native-a11y/all`) and write RNTL regression tests with `getByRole`/`getByLabelText` and `toHaveAccessibilityValue` ([[rn-quality-unit-testing]]).

## Code patterns

Semantic interactive element with state:

```tsx
<Pressable
  accessibilityRole="switch"
  accessibilityLabel="Push notifications"
  accessibilityState={{ checked: enabled, disabled: saving }}
  onPress={toggle}
  hitSlop={8}
  style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}
>
  <Switch value={enabled} onValueChange={toggle} />
</Pressable>
```

Group a row so it reads as one element:

```tsx
<Pressable
  accessible={true}
  accessibilityRole="button"
  accessibilityLabel={`${order.title}, ${order.status}, ${order.date}`}
  accessibilityHint="Opens order details"
  onPress={() => openOrder(order.id)}
>
  <Text>{order.title}</Text>
  <Text>{order.status}</Text>
  <Text>{order.date}</Text>
</Pressable>
```

Focus management and announcements:

```tsx
const headingRef = useRef<Text>(null);

useEffect(() => {
  const node = findNodeHandle(headingRef.current);
  if (node) AccessibilityInfo.setAccessibilityFocus(node);
}, []);

const onSubmitError = (message: string) => {
  setError(message);
  AccessibilityInfo.announceForAccessibility(message);
};

<Text ref={headingRef} accessibilityRole="header">Checkout</Text>
```

Reduced motion with Reanimated:

```tsx
import { useReducedMotion, withTiming } from 'react-native-reanimated';

const reduceMotion = useReducedMotion();

const style = useAnimatedStyle(() => ({
  transform: [
    { translateY: reduceMotion ? 0 : withTiming(offset.value) },
  ],
  opacity: withTiming(visible.value ? 1 : 0, { duration: reduceMotion ? 0 : 250 }),
}));
```

RNTL accessibility regression test:

```tsx
test('notification toggle is accessible', () => {
  render(<SettingsScreen />);
  const toggle = screen.getByRole('switch', { name: 'Push notifications' });
  expect(toggle).toHaveAccessibilityState({ checked: false });
  fireEvent.press(toggle);
  expect(toggle).toHaveAccessibilityState({ checked: true });
});
```

## Verification
- VoiceOver and TalkBack announce every interactive element with a role and an actionable label; composite rows read as a single element.
- Focus moves to the new screen's heading on navigation and stays trapped inside open modals.
- All touch targets measure at least 44x44 pt / 48x48 dp (verify with the Accessibility Inspector or layout inspector).
- Layouts remain usable at the largest iOS accessibility text size with no clipped or overlapping text.
- Text colors pass WCAG AA 4.5:1 in a contrast checker; no state is conveyed by color alone.
- Decorative animations are disabled or replaced when system reduce motion is on.
- `eslint-plugin-react-native-a11y` passes in CI and RNTL `getByRole` queries succeed for key screens.

## Edge cases & gotchas
- `accessible={true}` on a parent hides its children from the screen reader — never group containers that contain multiple independent controls.
- `Text` is accessible by default; redundant `accessibilityLabel` on it can drift from the visible text. Prefer labels only when the visual content is non-textual.
- `TouchableOpacity` is accessible by default, but a plain `View` with `onTouchEnd` is invisible to screen readers — always use `Pressable`/`Touchable*` for interactivity.
- `hitSlop` does not extend beyond the parent's bounds; if the parent is small, pad the parent instead.
- `announceForAccessibility` can be swallowed if fired during a screen transition — delay until after the transition settles (e.g. `InteractionManager.runAfterInteractions`).
- `setAccessibilityFocus` needs a native node handle; on Fabric, pass the ref of a host component (`View`/`Text`), not a composite component.
- TalkBack and VoiceOver order focus differently around absolutely-positioned views; verify order on both platforms, not just one.
- `maxFontSizeMultiplier` on a custom `Text` wrapper silently caps scaling app-wide — document and bound it per component, not globally.
- iOS `aria-*` prop aliases (`aria-label`, `aria-checked`) only map fully on RN 0.71+; on older versions use the `accessibility*` props.

## References
- React Native Accessibility guide: https://reactnative.dev/docs/accessibility
- AccessibilityInfo API: https://reactnative.dev/docs/accessibilityinfo
- Apple Human Interface Guidelines (touch targets): https://developer.apple.com/design/human-interface-guidelines/accessibility
- Android accessibility touch target docs: https://developer.android.com/guide/topics/ui/accessibility/apps#large-controls
- WCAG 2.2 contrast minimum: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- eslint-plugin-react-native-a11y: https://github.com/FormidableLabs/eslint-plugin-react-native-a11y
- Reanimated useReducedMotion: https://docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/
- RNTL accessibility queries: https://callstack.github.io/react-native-testing-library/docs/api/queries

## Related skills
- [[rn-quality-unit-testing]] - encode a11y queries (`getByRole`, `getByLabelText`) as regression tests
- [[rn-quality-e2e-testing]] - accessibility identifiers double as stable E2E selectors
- [[rn-quality-full-app-review]] - accessibility as one axis of a whole-app quality audit
