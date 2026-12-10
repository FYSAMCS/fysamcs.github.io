import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/provider';

export function FounderBadge({ label }: { label: string }) {
  const { theme } = useTheme();
  return (
    <View testID="founder-position" style={styles.badge}>
      <Text style={[styles.label, { fontFamily: theme.font }]}>{label}</Text>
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
});
