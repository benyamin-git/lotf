import { useI18n } from '../i18n'
import { Button } from './Button'
import { Sheet } from './Sheet'

export interface ConfirmSheetProps {
  open: boolean
  title: string
  body: string
  confirmLabel: string
  destructive?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmSheet({
  open,
  title,
  body,
  confirmLabel,
  destructive = false,
  onConfirm,
  onClose,
}: ConfirmSheetProps) {
  const { t } = useI18n()
  return (
    <Sheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <div className="btn-row">
          <Button variant="tonal" onClick={onClose}>
            {t('action.dismiss')}
          </Button>
          <Button variant={destructive ? 'text-loss' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="t-body body-text" style={{ margin: 0 }}>
        {body}
      </p>
    </Sheet>
  )
}
