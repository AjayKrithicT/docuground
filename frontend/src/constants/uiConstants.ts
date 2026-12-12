export const FILE_UPLOAD_CONSTRAINTS = {
  ALLOWED_EXTENSIONS: ['.pdf', '.md', '.txt'] as const,
  ACCEPT_ATTRIBUTE: '.pdf,.md,.txt',
  MAX_SIZE_BYTES: 25 * 1024 * 1024,
  MAX_SIZE_LABEL: '25 MB',
} as const;

export const INGESTION_STAGES = [
  'Extracting layout',
  'Chunking tables',
  'Generating embeddings',
] as const;

export const CHAT_SAMPLE_PROMPTS = [
  {
    title: 'Query structured tables',
    prompt: 'Summarize the pricing tiers, SLA commitments, and limits from the uploaded tables.',
  },
  {
    title: 'Extract key terms',
    prompt: 'What are the main obligations, notice periods, and termination terms?',
  },
  {
    title: 'Check dates & deadlines',
    prompt: 'List all critical deadlines, timelines, and submission windows mentioned.',
  },
] as const;

export const UI_COPY = {
  APP_NAME: 'DocuGround',
  APP_TAGLINE: 'Verifiable Multi-Tenant Document Intelligence',
  SIGN_OUT: 'Sign out',
  LOADING_SESSION: 'Verifying your session...',
  AUTH: {
    SIGN_IN_TITLE: 'Sign in to DocuGround',
    SIGN_UP_TITLE: 'Create your DocuGround account',
    SIGN_IN_SUBTITLE: 'Access your isolated document workspace and verifiable citations.',
    SIGN_UP_SUBTITLE:
      'Start uploading PDFs, Markdown, and text documents with strict tenant isolation.',
    EMAIL_LABEL: 'Email address',
    EMAIL_PLACEHOLDER: 'you@company.com',
    PASSWORD_LABEL: 'Password',
    PASSWORD_PLACEHOLDER: 'Minimum 8 characters',
    SIGN_IN_CTA: 'Sign in',
    SIGN_UP_CTA: 'Create account',
    SUBMITTING: 'Authenticating...',
    SWITCH_TO_SIGN_UP: "Don't have an account? Create one",
    SWITCH_TO_SIGN_IN: 'Already have an account? Sign in',
    INVALID_EMAIL: 'Please enter a valid email address.',
    PASSWORD_TOO_SHORT: 'Password must be at least 8 characters.',
    PASSWORD_TOO_LONG: 'Password must be at most 128 characters.',
    SHOW_PASSWORD: 'Show password',
    HIDE_PASSWORD: 'Hide password',
  },
  DOCUMENTS: {
    SIDEBAR_TITLE: 'Documents',
    UPLOAD_BUTTON: 'Upload document',
    UPLOADING_BUTTON: 'Indexing document...',
    DROPZONE_HINT: 'Drag & drop or click to upload PDF, .md, or .txt (max 25 MB)',
    DROPZONE_ACTIVE: 'Drop file to parse & index',
    EMPTY_TITLE: 'No documents uploaded yet',
    EMPTY_DESCRIPTION:
      'Upload a PDF, Markdown, or text file to extract tables, index chunks, and start asking grounded questions.',
    UPLOAD_NEW_VERSION: 'New Version',
    UPLOADING_VERSION: 'Updating...',
    DELETE_BUTTON: 'Delete',
    DELETE_CONFIRM_PROMPT: 'Permanently delete all versions & chunks?',
    DELETE_CONFIRM_YES: 'Confirm',
    DELETE_CONFIRM_CANCEL: 'Cancel',
    DELETING: 'Deleting...',
    SCOPE_ALL_BADGE: 'All active documents',
    CLEAR_SCOPE: 'Clear filter',
    UNSUPPORTED_EXTENSION: 'Only .pdf, .md, and .txt files are supported.',
    FILE_TOO_LARGE: 'File exceeds the 25 MB maximum upload size.',
  },
  CHAT: {
    HEADER_TITLE: 'Grounded Q&A',
    CLEAR_HISTORY: 'Clear chat',
    CLEARING_HISTORY: 'Clearing...',
    EMPTY_TITLE: 'Ask a question grounded in your documents',
    EMPTY_DESCRIPTION:
      'Every answer is synthesized strictly from your active document versions with clickable page-level citations.',
    INPUT_PLACEHOLDER: 'Ask a question about your uploaded documents...',
    INPUT_HINT: 'Press Enter to send · Shift+Enter for new line',
    SEND_BUTTON: 'Ask',
    SENDING_BUTTON: 'Retrieving & verifying...',
    ABSTAINED_BADGE: 'Abstained — Insufficient Document Evidence',
    CITATIONS_LABEL: 'Verified Sources',
    USER_ROLE_LABEL: 'You',
    ASSISTANT_ROLE_LABEL: 'DocuGround',
  },
  CITATION_INSPECTOR: {
    TITLE: 'Source Citation Excerpt',
    CLOSE: 'Close',
    COPY_QUOTE: 'Copy excerpt',
    COPIED_QUOTE: 'Copied',
    DOCUMENT_LABEL: 'Document',
    VERSION_LABEL: 'Version',
    PAGE_LABEL: 'Page',
    SECTION_LABEL: 'Section',
    CHUNK_TYPE_LABEL: 'Chunk Type',
    CHUNK_ID_LABEL: 'Verified Chunk ID',
    QUOTE_LABEL: 'Exact Quoted Excerpt',
  },
  TOASTS: {
    SIGNED_IN: 'Signed in to DocuGround.',
    ACCOUNT_CREATED: 'Account created and workspace initialized.',
    SIGNED_OUT: 'Signed out safely.',
    DOCUMENT_DELETED: 'Document and all derived chunks permanently deleted.',
    CHAT_CLEARED: 'Conversation history cleared.',
    EXCERPT_COPIED: 'Citation excerpt copied to clipboard.',
    COPY_FAILED: 'Unable to copy to clipboard.',
  },
  ERRORS: {
    GENERIC: 'Something went wrong. Please try again.',
    NETWORK: 'Unable to reach the DocuGround API. Please verify the server is running.',
  },
} as const;
