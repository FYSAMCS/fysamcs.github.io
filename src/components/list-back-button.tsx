import { useLanguage } from '../locales/provider';
import { returnToSource } from '../navigation/history';
import { routes } from '../navigation/routes';
import { Button } from './ui';

export function ListBackButton({
  route,
  detail,
}: {
  route: 'events' | 'announcements' | 'resources';
  detail: boolean;
}) {
  const { t } = useLanguage();
  return (
    <Button
      title={t('Back')}
      icon="back"
      variant="ghost"
      onPress={() =>
        returnToSource(route, detail ? routes[route].pathname : undefined)
      }
    />
  );
}
