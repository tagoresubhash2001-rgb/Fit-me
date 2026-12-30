import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { Button, PageHeader } from '../../components/ui';
import { RangeFilter } from './RangeFilter';
import { StepsPanel } from './BodyPanels';

/** Dedicated Steps & activity trends screen opened from Home or reminders (`/steps`). */
export default function StepsScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="stagger flex flex-col gap-4" id="steps-screen">
      <PageHeader
        title={t('steps.title')}
        subtitle={t('steps.subtitle')}
        actions={
          <Button
            id="steps-back-home"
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
        <StepsPanel />
      </div>
    </div>
  );
}
