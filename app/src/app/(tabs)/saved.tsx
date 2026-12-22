import { ComingSoon } from '@/components/ComingSoon';
import { t } from '@/i18n';

export default function SavedScreen() {
  return <ComingSoon title={t('tabSaved')} body={t('comingSaved')} icon="heart" />;
}
