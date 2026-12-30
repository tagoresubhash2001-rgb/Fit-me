import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { LifeBuoy } from 'lucide-react';
import { Button, Card } from '../../components/ui';

/** Settings: customer-friendly Help & Support entry point. */
export function SupportCards() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Card id="help-entry" className="flex scroll-mt-24 items-center gap-3">
      <LifeBuoy className="h-5 w-5 shrink-0 text-primary-text" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold text-ink">{t('help.title')}</p>
        <p className="text-small text-muted">{t('help.entryBody')}</p>
      </div>
      <Button size="sm" variant="secondary" onClick={() => navigate('/help')}>
        {t('stories.open')}
      </Button>
    </Card>
  );
}
