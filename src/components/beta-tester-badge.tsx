import { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { useTheme } from '../theme/provider';

export function BetaTesterBadge({ label }: { label: string }) {
  const { theme } = useTheme();
  const gradient = 'beta-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <View testID="beta-tester-position" style={styles.badge}>
      <View
        pointerEvents="none"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 120 28"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id={gradient} x1="0%" y1="40%" x2="100%" y2="60%">
              <Stop offset="0%" stopColor="#a1f2db" />
              <Stop offset="53%" stopColor="#c9c8fa" />
              <Stop offset="100%" stopColor="#a3def4" />
            </LinearGradient>
          </Defs>
          <Rect width="120" height="28" fill={`url(#${gradient})`} />
          <Path
            d="M0 12C27 -10 48 9 70 10S105 4 120 0V28H0Z"
            fill="#f5ffff"
            fillOpacity={0.24}
            stroke="#f9ffff"
            strokeOpacity={0.44}
            strokeWidth={0.6}
          />
          <Path
            d="M0 25C31 12 46 21 71 25S104 21 120 12V28H0Z"
            fill="#7cdde6"
            fillOpacity={0.32}
            stroke="#f9ffff"
            strokeOpacity={0.54}
            strokeWidth={0.6}
          />
          <Circle cx="10" cy="17" r="0.8" fill="#fff" fillOpacity={0.85} />
          <Circle cx="96" cy="5" r="0.65" fill="#fff" fillOpacity={0.85} />
          <Circle cx="108" cy="9" r="0.5" fill="#fff" fillOpacity={0.8} />
          <Circle cx="111" cy="22" r="0.6" fill="#fff" fillOpacity={0.8} />
        </Svg>
      </View>
      <Text style={[styles.label, { fontFamily: theme.font }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#b7e7eb',
    borderColor: '#b9e8ef',
    borderWidth: 1,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  label: {
    color: '#084450',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
  },
});
