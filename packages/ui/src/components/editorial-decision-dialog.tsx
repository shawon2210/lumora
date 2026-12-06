import * as React from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './dialog';
import { Button } from './button';
import { cn } from '../styles/cn';

export interface EditorialDecisionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  postTitle: string;
  currentStatus: string;
  onDecision: (decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT', reason?: string) => void;
  isPending: boolean;
  availableActions: Array<{
    decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
    label: string;
    description: string;
  }>;
}

const decisionConfig: Record<
  'APPROVE' | 'REQUEST_CHANGES' | 'REJECT',
  { label: string; description: string; variant: 'default' | 'destructive' | 'outline' }
> = {
  APPROVE: {
    label: 'Approve & Publish',
    description: 'Publish the post publicly.',
    variant: 'default',
  },
  REQUEST_CHANGES: {
    label: 'Request Changes',
    description: 'Send the post back to the author for revisions.',
    variant: 'outline',
  },
  REJECT: {
    label: 'Reject & Archive',
    description: 'Archive the post. It will no longer be visible.',
    variant: 'destructive',
  },
};

export function EditorialDecisionDialog({
  open,
  onOpenChange,
  postTitle,
  currentStatus,
  onDecision,
  isPending,
  availableActions,
}: EditorialDecisionDialogProps) {
  const [reason, setReason] = React.useState('');

  const handleDecision = (decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT') => {
    onDecision(decision, reason || undefined);
    setReason('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editorial Decision</DialogTitle>
          <DialogDescription>
            Decide on “{postTitle}” (currently {currentStatus}).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {availableActions.map((action) => {
            const config = decisionConfig[action.decision];
            return (
              <button
                key={action.decision}
                onClick={() => handleDecision(action.decision)}
                disabled={isPending}
                className={cn(
                  'w-full flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors',
                  config.variant === 'default'
                    ? 'bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50'
                    : config.variant === 'destructive'
                      ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50'
                      : 'border-input text-foreground hover:bg-accent disabled:opacity-50',
                )}
              >
                {config.label}
              </button>
            );
          })}
          {availableActions.some((a) => a.decision === 'REQUEST_CHANGES') && (
            <div className="border-t pt-3">
              <label className="block text-xs font-medium text-foreground mb-2">
                Reason (optional)
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50"
                disabled={isPending}
                placeholder="Why are you requesting changes?"
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
