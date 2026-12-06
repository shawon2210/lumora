import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Plus,
  Search,
  MoreHorizontal,
  Edit,
  Eye,
  Trash2,
  FileText,
  RefreshCw,
  Send,
  Gavel,
  CheckCircle2,
  Archive,
  AlertCircle,
} from 'lucide-react';
import {
  useBlogPosts,
  useDeletePost,
  useDebounce,
  useSubmitForReview,
  useEditorialDecision,
  usePublishPost,
  useArchivePost,
} from '@/hooks';
import {
  Card,
  Button,
  EditorialStatusBadge,
  EditorialDecisionDialog,
  Skeleton,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@lumora/ui';
import { ErrorBoundary } from '@/components/error-boundary';
import { useAuthStore } from '@/store/auth-store';
import type { BlogPost } from '@lumora/shared';

const TABS = [
  { label: 'All', status: undefined },
  { label: 'Published', status: 'PUBLISHED' },
  { label: 'Drafts', status: 'DRAFT' },
  { label: 'In Review', status: 'IN_REVIEW' },
  { label: 'Changes Requested', status: 'REQUEST_CHANGES' },
  { label: 'Archived', status: 'ARCHIVED' },
] as const;

type Decision = 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';

const DECISION_ACTIONS: Array<{
  decision: Decision;
  label: string;
  description: string;
}> = [
  { decision: 'APPROVE', label: 'Approve & Publish', description: 'Publish the post.' },
  {
    decision: 'REQUEST_CHANGES',
    label: 'Request Changes',
    description: 'Send it back to the author.',
  },
  { decision: 'REJECT', label: 'Reject & Archive', description: 'Archive the post.' },
];

function BlogContent() {
  const nav = useNavigate();
  const [tab, setTab] = useState('All');
  const [q, setQ] = useState('');
  const [pg, setPg] = useState(1);
  const [del, setDel] = useState<BlogPost | null>(null);
  const [decisionPost, setDecisionPost] = useState<BlogPost | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const user = useAuthStore((s) => s.user);
  const canReview = user?.role === 'MODERATOR' || user?.role === 'ADMIN';
  const status = TABS.find((t) => t.label === tab)?.status;
  const { data, isLoading, error, refetch } = useBlogPosts({
    page: pg,
    limit: 10,
    status,
    search: useDebounce(q, 400) || undefined,
  });
  const delM = useDeletePost();
  const submitM = useSubmitForReview();
  const decisionM = useEditorialDecision();
  const publishM = usePublishPost();
  const archiveM = useArchivePost();
  const p = data?.posts || [];
  const m = data?.meta;

  const runAction = async (action: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  const availableActions = (post: BlogPost) => {
    if (post.status !== 'IN_REVIEW' || !canReview) return [];
    return DECISION_ACTIONS;
  };

  const handleSubmitForReview = (post: BlogPost) =>
    runAction(() => submitM.mutateAsync({ id: post.id }));

  const handleEditorialDecision = (decision: Decision, reason?: string) => {
    if (!decisionPost) return Promise.resolve();
    return runAction(async () => {
      await decisionM.mutateAsync({ id: decisionPost.id, decision, reason });
      setDecisionPost(null);
    });
  };

  const handlePublishPost = (post: BlogPost) =>
    runAction(() => publishM.mutateAsync({ id: post.id }));

  const handleArchivePost = (post: BlogPost) =>
    runAction(() => archiveM.mutateAsync({ id: post.id }));

  if (error)
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-4">
        <p className="text-text-secondary text-sm">Failed to load posts</p>
        <Button onClick={() => refetch()} className="gap-2">
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  if (isLoading)
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="mt-3 h-3 w-full" />
              <Skeleton className="mt-1 h-3 w-2/3" />
              <Skeleton className="mt-4 h-6 w-20 rounded-full" />
            </Card>
          ))}
        </div>
      </div>
    );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-text-primary text-2xl font-semibold">Blog</h1>
        <Button className="gap-2" onClick={() => nav('/dashboard/blog/new')}>
          <Plus className="h-4 w-4" />
          New Post
        </Button>
      </div>
      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          {actionError}
        </div>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="bg-surface-secondary flex gap-1 overflow-x-auto rounded-xl p-1">
          {TABS.map(({ label }) => (
            <button
              key={label}
              onClick={() => {
                setTab(label);
                setPg(1);
              }}
              className={`whitespace-nowrap rounded-lg px-4 py-1.5 text-sm font-medium transition-all ${tab === label ? 'bg-surface-primary text-text-primary shadow-xs' : 'text-text-secondary hover:text-text-primary'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="text-text-tertiary pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search posts..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPg(1);
            }}
            className="border-border-secondary bg-surface-secondary text-text-primary placeholder-text-tertiary focus:border-primary-500/30 focus:ring-primary-500/10 w-full rounded-xl border py-2 pl-10 pr-4 text-sm outline-none transition-all focus:ring-1"
          />
        </div>
      </div>
      {p.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <FileText className="text-text-tertiary h-12 w-12" />
          <h3 className="text-text-primary mt-4 text-lg font-medium">No posts yet</h3>
          <p className="text-text-secondary mt-1 text-sm">
            Get started by creating your first blog post.
          </p>
          <Button className="mt-6 gap-2" onClick={() => nav('/dashboard/blog/new')}>
            <Plus className="h-4 w-4" />
            Create Post
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {p.map((post) => (
            <motion.div
              key={post.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <Card className="group cursor-pointer transition-all hover:brightness-110">
                <div className="from-primary-500/20 to-primary-600/10 relative h-40 overflow-hidden rounded-t-2xl bg-gradient-to-br">
                  {post.coverImage ? (
                    <img src={post.coverImage} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <FileText className="text-primary-400/40 h-10 w-10" />
                    </div>
                  )}
                  <div className="absolute right-3 top-3">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/20 text-white/80 transition-colors hover:bg-black/40">
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-40">
                        <DropdownMenuItem onClick={() => nav(`/dashboard/blog/${post.id}/edit`)}>
                          <Edit className="mr-2 h-4 w-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Eye className="mr-2 h-4 w-4" />
                          View
                        </DropdownMenuItem>
                        {(post.status === 'DRAFT' || post.status === 'REQUEST_CHANGES') &&
                          (post.author?.id === user?.id || canReview) && (
                            <DropdownMenuItem onClick={() => void handleSubmitForReview(post)}>
                              <Send className="mr-2 h-4 w-4" />
                              Submit for review
                            </DropdownMenuItem>
                          )}
                        {post.status === 'IN_REVIEW' && canReview && (
                          <>
                            <DropdownMenuItem onClick={() => setDecisionPost(post)}>
                              <Gavel className="mr-2 h-4 w-4" />
                              Review
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void handlePublishPost(post)}>
                              <CheckCircle2 className="mr-2 h-4 w-4" />
                              Publish
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void handleArchivePost(post)}>
                              <Archive className="mr-2 h-4 w-4" />
                              Archive
                            </DropdownMenuItem>
                          </>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-error" onClick={() => setDel(post)}>
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-2">
                    <EditorialStatusBadge status={post.status} />
                    {post.tags?.slice(0, 2).map((t) => (
                      <span
                        key={t}
                        className="bg-primary-500/10 text-primary-400 rounded-full px-2.5 py-0.5 text-xs"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <h3 className="text-text-primary mt-3 line-clamp-2 text-sm font-medium">
                    {post.title}
                  </h3>
                  <p className="text-text-tertiary mt-1 line-clamp-2 text-xs">{post.excerpt}</p>
                  <div className="border-border-secondary mt-4 flex items-center justify-between border-t pt-3">
                    <span className="text-text-tertiary text-xs">
                      {post.author?.name || 'Unknown'}
                    </span>
                    <span className="text-text-tertiary text-xs">
                      {new Date(post.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
      {m && m.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            onClick={() => setPg((p) => Math.max(1, p - 1))}
            disabled={!m.hasPrev}
            className="border-border-secondary text-text-secondary hover:bg-surface-secondary rounded-xl border px-4 py-2 text-sm transition-all disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-text-secondary px-4 text-sm">
            Page {m.page} of {m.totalPages}
          </span>
          <button
            onClick={() => setPg((p) => p + 1)}
            disabled={!m.hasNext}
            className="border-border-secondary text-text-secondary hover:bg-surface-secondary rounded-xl border px-4 py-2 text-sm transition-all disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
      <Dialog
        open={!!del}
        onOpenChange={(o) => {
          if (!o) setDel(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Post</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{del?.title}"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDel(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                await delM.mutateAsync({ id: del!.id });
                setDel(null);
              }}
              disabled={delM.isPending}
            >
              {delM.isPending ? 'Deleting...' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <EditorialDecisionDialog
        open={!!decisionPost}
        onOpenChange={(open) => {
          if (!open) setDecisionPost(null);
        }}
        postTitle={decisionPost?.title ?? ''}
        currentStatus={decisionPost?.status ?? ''}
        isPending={decisionM.isPending}
        availableActions={decisionPost ? availableActions(decisionPost) : []}
        onDecision={handleEditorialDecision}
      />
    </motion.div>
  );
}

export default function BlogPage() {
  return (
    <ErrorBoundary>
      <BlogContent />
    </ErrorBoundary>
  );
}
