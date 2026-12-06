import React from 'react';

import { cn } from '../styles/cn';

export interface EditorialStatusBadgeProps {
  status: string;
  className?: string;
}

/**
 * Workflow status badge with role-appropriate styling for editorial states.
 *
 * - DRAFT: amber
 * - IN_REVIEW: blue
 * - REQUEST_CHANGES: orange
 * - PUBLISHED: emerald
 * - ARCHIVED: neutral
 */
export function EditorialStatusBadge({
  status,
  className,
}: EditorialStatusBadgeProps) {
  const variants: Record<string, string> = {
    DRAFT: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    IN_REVIEW: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    REQUEST_CHANGES: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
    PUBLISHED: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    ARCHIVED: 'bg-neutral-500/10 text-neutral-400 border-neutral-500/20',
  };

  const labels: Record<string, string> = {
    DRAFT: 'Draft',
    IN_REVIEW: 'In Review',
    REQUEST_CHANGES: 'Changes Requested',
    PUBLISHED: 'Published',
    ARCHIVED: 'Archived',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        variants[status] || 'bg-neutral-500/10 text-neutral-400',
        className,
      )}
    >
      {labels[status] || status}
    </span>
  );
}
