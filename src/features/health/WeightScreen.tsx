import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { Button, PageHeader } from '../../components/ui';
import { RangeFilter } from './RangeFilter';
import { WeightPanel } from './BodyPanels';

/** Dedicated Weight & body measurements screen opened from Home or reminders (`/weight`). */
export default function WeightScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="stagger flex flex-col gap-4" id="weight-screen">
      <PageHeader
        title={t('weight.title')}
        subtitle={t('weight.subtitle')}
        actions={
          <Button
            id="weight-back-home"
            variant="secondary"
            size="sm"
            icon={<ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />}
            onClick={() => navigate('/')}
          >
            {t('common.back')}
          </Button>
        }
      />
      <div className="card-enter flex justify-end">
        <RangeFilter className="md:w-80" />
      </div>
      <div className="stagger page-enter grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5">
        <WeightPanel />
      </div>
    </div>
  );
}
