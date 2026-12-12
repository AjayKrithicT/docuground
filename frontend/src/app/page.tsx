'use client';

import { Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { ChatWorkspace } from '@/components/chat/ChatWorkspace';
import { CitationInspector } from '@/components/chat/CitationInspector';
import { DocumentSidebar } from '@/components/documents/DocumentSidebar';
import { UI_COPY } from '@/constants/uiConstants';
import { useAuthViewModel } from '@/viewmodels/useAuthViewModel';
import { useChatViewModel } from '@/viewmodels/useChatViewModel';
import { useDocumentsViewModel } from '@/viewmodels/useDocumentsViewModel';

export default function HomePage() {
  const auth = useAuthViewModel();
  const isAuthenticated = auth.user !== null;
  const docs = useDocumentsViewModel(isAuthenticated);
  const chat = useChatViewModel(isAuthenticated);

  if (auth.isCheckingSession) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-6">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.12),transparent_55%)]" />
        <div className="relative flex items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/80 px-6 py-4 text-sm text-slate-200 shadow-2xl backdrop-blur">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
          <span>{UI_COPY.LOADING_SESSION}</span>
        </div>
      </main>
    );
  }

  if (!auth.user) {
    return (
      <AuthScreen
        isSubmitting={auth.isSubmitting}
        serverError={auth.error}
        onLogin={auth.login}
        onRegister={auth.register}
        onClearServerError={auth.clearError}
      />
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-950 animate-fade-in">
      <header className="flex shrink-0 items-center justify-between border-b border-slate-800/80 bg-slate-900/75 px-5 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold tracking-wide text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>{UI_COPY.APP_NAME}</span>
          </div>
          <span className="hidden text-xs text-slate-400 sm:inline">{UI_COPY.APP_TAGLINE}</span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden max-w-[220px] truncate rounded-md border border-slate-800 bg-slate-950/60 px-2.5 py-1 font-mono text-[11px] text-slate-300 sm:inline-block">
            {auth.user.email}
          </span>
          <button
            type="button"
            onClick={() => void auth.logout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-400" />
            <span>{UI_COPY.SIGN_OUT}</span>
          </button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <DocumentSidebar
          documents={docs.documents}
          isLoading={docs.isLoading}
          isUploading={docs.isUploading}
          uploadingVersionDocId={docs.uploadingVersionDocId}
          deletingDocId={docs.deletingDocId}
          selectedDocumentIds={docs.selectedDocumentIds}
          error={docs.error}
          statusNotice={docs.statusNotice}
          onUploadNewDocument={docs.uploadNewDocument}
          onUploadNewVersion={docs.uploadNewVersion}
          onDeleteDocument={docs.deleteDocument}
          onToggleDocumentScope={docs.toggleDocumentScope}
          onClearScopeSelection={docs.clearScopeSelection}
          onClearFeedback={docs.clearFeedback}
        />

        <ChatWorkspace
          messages={chat.messages}
          documents={docs.documents}
          selectedDocumentIds={docs.selectedDocumentIds}
          selectedCitation={chat.selectedCitation}
          isLoadingHistory={chat.isLoadingHistory}
          isSending={chat.isSending}
          isClearing={chat.isClearing}
          error={chat.error}
          onSendQuestion={chat.sendQuestion}
          onClearHistory={chat.clearHistory}
          onSelectCitation={(citation) => chat.selectCitation(citation)}
          onClearError={chat.clearError}
        />

        <CitationInspector
          citation={chat.selectedCitation}
          onClose={() => chat.selectCitation(null)}
        />
      </main>
    </div>
  );
}
