import * as SecureStore from 'expo-secure-store';
import { useTheme } from '../theme/provider';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

function ControlTransitions() {
  const {
    theme: { motion },
  } = useTheme();
  return (
    <style>{`
    @media (prefers-reduced-motion: no-preference) {
      :where(button, input, textarea, select, a, [role="button"], [role="link"],
        [role="tab"], [role="radio"], [role="checkbox"], [role="switch"],
        [role="gridcell"], [role="row"], [aria-selected], [aria-pressed]) {
        transition-property: background-color, border-color, color, box-shadow;
        transition-duration: ${motion.selection}ms;
        transition-timing-function: ease-out;
      }
      [data-testid="desktop-sidebar"] {
        transition: width ${motion.content}ms ease-out, padding ${motion.content}ms ease-out;
        overflow: hidden;
      }
      @keyframes hub-enter {
        from { opacity: 0; translate: 0 6px; }
      }
      :where([role="alert"], [role="status"], [data-testid="navigation-row"],
        [role="toolbar"], [role="listitem"], [role="tabpanel"]) {
        animation: hub-enter ${motion.content}ms ease-out;
      }
    }
  `}</style>
  );
}

type MotionPreference = 'system' | 'reduced';
const preferenceKey = 'microhub.motion';
const MotionContext = createContext({
  reduced: true,
  preference: 'system' as MotionPreference,
  setPreference: (_preference: MotionPreference) => {},
});

export function MotionProvider({ children }: PropsWithChildren) {
  const [systemReduced, setSystemReduced] = useState(true);
  const [preference, updatePreference] = useState<MotionPreference>('system');
  const changed = useRef(false);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const saved =
          Platform.OS === 'web'
            ? window.localStorage.getItem(preferenceKey)
            : await SecureStore.getItemAsync(preferenceKey);
        if (active && !changed.current && saved === 'reduced')
          updatePreference(saved);
      } catch {
        // System motion remains available if device storage is unavailable.
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const setPreference = useCallback((value: MotionPreference) => {
    changed.current = true;
    updatePreference(value);
    writes.current = writes.current.then(async () => {
      try {
        if (Platform.OS === 'web')
          window.localStorage.setItem(preferenceKey, value);
        else await SecureStore.setItemAsync(preferenceKey, value);
      } catch {
        // The in-memory preference still takes effect.
      }
    });
  }, []);

  useEffect(() => {
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.matchMedia
    ) {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      const update = () => setSystemReduced(media.matches);
      update();
      media.addEventListener('change', update);
      return () => media.removeEventListener('change', update);
    }
    let current = true;
    let receivedChange = false;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (value) => {
        receivedChange = true;
        setSystemReduced(value);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (current && !receivedChange) setSystemReduced(value);
      })
      .catch(() => {});
    return () => {
      current = false;
      subscription.remove();
    };
  }, []);
  return (
    <MotionContext.Provider
      value={{
        reduced: systemReduced || preference === 'reduced',
        preference,
        setPreference,
      }}
    >
      {Platform.OS === 'web' && !systemReduced && preference !== 'reduced' && (
        <ControlTransitions />
      )}
      {children}
    </MotionContext.Provider>
  );
}
export const useMotionPreference = () => useContext(MotionContext);
export const useReducedMotion = () => useMotionPreference().reduced;
export function useGlitchOffset(active = true, playthrough = 0) {
  const reduced = useReducedMotion();
  const [offset] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active || reduced) return;
    const nudge = (toValue: number, duration: number) =>
      Animated.timing(offset, {
        toValue,
        duration,
        useNativeDriver: Platform.OS !== 'web',
      });
    const animation = Animated.sequence([
      Animated.delay(240),
      nudge(2, 40),
      nudge(-1, 35),
      nudge(0, 65),
    ]);
    animation.start();
    return () => {
      animation.stop();
      offset.setValue(0);
    };
  }, [active, offset, playthrough, reduced]);
  return reduced ? undefined : offset;
}

type MotionRoute = {
  key: string;
  depth: number;
  direction: number;
  pathname?: string;
  sectionChange?: boolean;
};
const RouteMotionContext = createContext<MotionRoute | null>(null);

export function RouteMotionProvider({
  routeKey,
  pathname,
  depth,
  detail,
  children,
}: PropsWithChildren<{
  routeKey: string;
  pathname?: string;
  depth: number;
  detail: boolean;
}>) {
  const [route, setRoute] = useState<MotionRoute>({
    key: routeKey,
    pathname,
    depth,
    direction: detail ? 24 : 0,
  });
  if (route.key !== routeKey)
    setRoute({
      key: routeKey,
      pathname,
      sectionChange: pathname === '/attendance' && route.pathname === pathname,
      depth,
      direction: depth < route.depth ? -24 : detail ? 24 : 0,
    });
  return (
    <RouteMotionContext.Provider value={route}>
      {children}
    </RouteMotionContext.Provider>
  );
}
export const useRouteMotion = () => useContext(RouteMotionContext);

function useProgress(
  duration: number,
  trigger?: string | number,
  delay = 0,
  active = true,
) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced || !active) return;
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.start();
    return () => {
      animation.stop();
      progress.setValue(1);
    };
  }, [active, delay, duration, progress, reduced, trigger]);
  return progress;
}

type RevealProps = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  delay?: number;
  testID?: string;
  variant?: 'content' | 'page' | 'overlay';
  direction?: number;
  trigger?: string;
  fullOpacity?: boolean;
}>;

export function Reveal({
  immediate,
  ...props
}: RevealProps & { immediate?: boolean }) {
  return immediate ? (
    <View style={props.style} testID={props.testID}>
      {props.children}
    </View>
  ) : Platform.OS === 'web' ? (
    <BrowserReveal {...props} />
  ) : (
    <AnimatedReveal {...props} />
  );
}

// Start before paint and keep animation off the JS thread during route loading.
// Do not remount the content: editors and the register must retain focus.
function BrowserReveal({
  children,
  style,
  testID,
  delay = 0,
  variant = 'content',
  direction = 0,
  trigger,
  fullOpacity,
}: RevealProps) {
  const node = useRef<React.ComponentRef<typeof View>>(null);
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  const route = useRouteMotion();
  const duration =
    variant === 'page' && route?.sectionChange
      ? theme.motion.content
      : theme.motion[variant];
  useLayoutEffect(() => {
    const element = node.current as unknown as HTMLElement | null;
    if (reduced || !element?.animate) return;
    const overlay = variant === 'overlay';
    const dy = direction ? 0 : variant === 'page' ? 22 : 10;
    const animation = element.animate(
      [
        {
          opacity: fullOpacity ? 1 : 0.18,
          transform: `translate(${direction}px, ${dy}px) scale(${overlay ? 0.95 : 1})`,
        },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration,
        delay,
        easing: 'cubic-bezier(.2,.75,.25,1)',
        fill: 'backwards',
      },
    );
    return () => animation.cancel();
  }, [delay, direction, duration, fullOpacity, reduced, trigger, variant]);
  return (
    <View ref={node} style={style} testID={testID}>
      {children}
    </View>
  );
}

function AnimatedReveal({
  children,
  style,
  delay = 0,
  testID,
  variant = 'content',
  direction = 0,
  trigger,
  fullOpacity = false,
}: RevealProps) {
  const { theme } = useTheme();
  const progress = useProgress(theme.motion[variant], trigger, delay);
  const overlay = variant === 'overlay';
  const page = variant === 'page';
  const shift = overlay ? 10 : page ? (direction ? 0 : 16) : 10;
  const frames = [0, 0.65, 0.84, 1];
  return (
    <Animated.View
      testID={testID}
      style={[
        style,
        {
          opacity: fullOpacity
            ? 1
            : progress.interpolate({
                inputRange: [0, 0.65, 1],
                outputRange: [page ? 0.72 : 0.4, 1, 1],
              }),
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: frames,
                outputRange: [direction, -direction * 0.12, 0, 0],
              }),
            },
            {
              translateY: progress.interpolate({
                inputRange: frames,
                outputRange: [shift, -shift * 0.15, 0, 0],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: frames,
                outputRange: [overlay ? 0.94 : 1, overlay ? 1.02 : 1, 1, 1],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const decoration = {
  pointerEvents: 'none',
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  'aria-hidden': true,
} as const;

export function MotionSweep({
  trigger,
  overlay = false,
}: {
  trigger?: string;
  overlay?: boolean;
}) {
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  const progress = useProgress(
    overlay ? theme.motion.overlay : theme.motion.page,
    trigger,
  );
  const width = overlay ? 150 : 124;
  if (reduced) return null;
  return (
    <View
      {...decoration}
      style={{
        position: 'absolute',
        bottom: overlay ? undefined : -5,
        top: overlay ? 0 : undefined,
        left: 0,
        width,
        height: 2,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{
          width: 64,
          height: 2,
          borderRadius: 1,
          backgroundColor: theme.color.primary,
          opacity: progress.interpolate({
            inputRange: [0, 0.24, 0.72, 1],
            outputRange: [0, 0.9, 0.75, 0],
          }),
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [-64, width],
              }),
            },
          ],
        }}
      />
    </View>
  );
}

export function MotionBackdrop({ color }: { color: string }) {
  const { theme } = useTheme();
  const opacity = useProgress(theme.motion.overlay);
  return (
    <Animated.View
      {...decoration}
      style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]}
    />
  );
}

const sparkOffsets = [
  [-10, -12],
  [6, -17],
  [23, -10],
  [26, 8],
  [12, 16],
  [-7, 12],
] as const;
export function SuccessBurst({
  trigger = 1,
  color,
}: {
  trigger?: number;
  color?: string;
}) {
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  const progress = useProgress(theme.motion.feedback, trigger, 0, trigger > 0);
  if (reduced || !trigger) return null;
  return (
    <View
      {...decoration}
      testID="motion-success"
      style={{
        position: 'absolute',
        top: '50%',
        left: 14,
        width: 1,
        height: 1,
      }}
    >
      {sparkOffsets.map(([x, y], index) => (
        <Animated.View
          key={index}
          style={{
            position: 'absolute',
            width: 4,
            height: 4,
            borderRadius: 2,
            backgroundColor: color ?? theme.color.successText,
            opacity: progress.interpolate({
              inputRange: [0, 0.25, 1],
              outputRange: [0, 1, 0],
            }),
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, x],
                }),
              },
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, y],
                }),
              },
              {
                scale: progress.interpolate({
                  inputRange: [0, 0.35, 1],
                  outputRange: [0, 1.2, 0.5],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

export function LoadingSweep({ width }: { width: number }) {
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced || width <= 0) return;
    const cycle = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: theme.motion.shimmer,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
        isInteraction: false,
      }),
    );
    const start = setTimeout(() => cycle.start(), theme.motion.loadingDelay);
    return () => {
      clearTimeout(start);
      cycle.stop();
      progress.setValue(0);
    };
  }, [
    progress,
    reduced,
    theme.motion.loadingDelay,
    theme.motion.shimmer,
    width,
  ]);
  if (reduced || width <= 0) return null;
  return (
    <View
      {...decoration}
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      <Animated.View
        style={{
          width: width * 0.24,
          height: '100%',
          backgroundColor: theme.color.primary,
          opacity: progress.interpolate({
            inputRange: [0, 0.25, 0.75, 1],
            outputRange: [0, 0.13, 0.13, 0],
          }),
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [-width * 0.24, width],
              }),
            },
          ],
        }}
      />
    </View>
  );
}

export function NavMarker({ y, height }: { y: number; height: number }) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const [offset] = useState(() => new Animated.Value(y));
  useEffect(() => {
    if (reduced) {
      offset.setValue(y);
      return;
    }
    const animation = Animated.timing(offset, {
      toValue: y,
      duration: theme.motion.selection,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [offset, reduced, theme.motion.selection, y]);
  return (
    <Animated.View
      {...decoration}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: 3,
        height,
        borderRadius: 2,
        backgroundColor: theme.color.primary,
        transform: [{ translateY: offset }],
      }}
    />
  );
}

export function AnimatedMark({
  children,
  active,
  success = 0,
}: PropsWithChildren<{ active: boolean; success?: number }>) {
  const { theme } = useTheme();
  const progress = useProgress(
    success ? theme.motion.feedback : theme.motion.selection,
    success,
    0,
    active,
  );
  return (
    <Animated.View
      style={{
        transform: [
          {
            scale: active
              ? progress.interpolate({
                  inputRange: [0, 0.45, 0.85, 1],
                  outputRange: [0.6, 1.24, 0.98, 1],
                })
              : 1,
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
export function MotionPressable({
  style,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  onFocus,
  onBlur,
  ...props
}: PressableProps) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    animation.current?.stop();
    scale.setValue(1);
    return () => animation.current?.stop();
  }, [reduced, props.disabled, scale]);
  const move = (toValue: number) => {
    animation.current?.stop();
    if (reduced || props.disabled) {
      scale.setValue(1);
      return;
    }
    animation.current = Animated.timing(scale, {
      toValue,
      duration: toValue === 1 ? theme.motion.release : theme.motion.press,
      easing:
        toValue === 1 ? Easing.out(Easing.back(1.5)) : Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.current.start();
  };
  return (
    <AnimatedPressable
      {...props}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onHoverIn={(event) => {
        setHovered(true);
        onHoverIn?.(event);
      }}
      onHoverOut={(event) => {
        setHovered(false);
        onHoverOut?.(event);
      }}
      onPressIn={(event) => {
        setPressed(true);
        move(0.985);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        move(1);
        onPressOut?.(event);
      }}
      style={[
        typeof style === 'function'
          ? style({ pressed: pressed && !props.disabled, hovered })
          : style,
        focused &&
          Platform.OS === 'web' && {
            outlineStyle: 'solid',
            outlineWidth: 2,
            outlineColor: theme.color.focus,
            outlineOffset: 3,
          },
        { transform: [{ scale }] },
      ]}
    />
  );
}
