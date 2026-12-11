import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/provider';
import { useReducedMotion } from './motion';

export function FounderBadge({ label }: { label: string }) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const [offset] = useState(() => new Animated.Value(0));

  useFocusEffect(
    useCallback(() => {
      if (reduced) return;
      const move = (toValue: number, duration: number, delay = 0) =>
        Animated.timing(offset, {
          toValue,
          delay,
          duration,
          useNativeDriver: true,
          isInteraction: false,
        });
      const animation = Animated.loop(
        Animated.sequence([
          move(-3, 0, 120),
          move(2, 40),
          move(0, 110),
          move(0, 2730),
        ]),
      );
      animation.start();
      return () => {
        animation.stop();
        offset.setValue(0);
      };
    }, [offset, reduced]),
  );

  const labelStyle = [styles.label, { fontFamily: theme.font }];
  return (
    <View testID="founder-position" style={styles.badge}>
      <Text style={labelStyle}>{label}</Text>
      {!reduced && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.slice}
        >
          <Animated.Text
            style={[
              labelStyle,
              styles.tint,
              {
                opacity: offset.interpolate({
                  inputRange: [-1, 0, 1],
                  outputRange: [0.85, 0, 0.7],
                  extrapolate: 'clamp',
                }),
                transform: [{ translateX: offset }],
              },
            ]}
          >
            {label}
          </Animated.Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#45eba3',
    backgroundColor: '#082b24',
    paddingHorizontal: 9,
    paddingVertical: 3,
    shadowColor: '#00ce80',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  label: {
    color: '#a0ffcf',
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 16,
    textShadowColor: '#208e74',
    textShadowOffset: { width: 1, height: 0 },
    textShadowRadius: 1,
  },
  slice: {
    position: 'absolute',
    top: 7,
    left: 4,
    right: 4,
    height: 7,
    overflow: 'hidden',
    alignItems: 'center',
  },
  tint: {
    color: '#ed83c8',
    marginTop: -4,
  },
});
