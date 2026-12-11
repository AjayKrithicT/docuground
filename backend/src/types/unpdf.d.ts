declare module 'unpdf' {
  export interface StructuredTextItem {
    str: string;
    x: number;
    y: number;
    width: number;
    height: number;
    fontSize: number;
    fontFamily: string;
    dir: 'ltr' | 'rtl' | 'ttb';
    hasEOL: boolean;
  }

  export interface PdfDocumentProxyLike {
    numPages: number;
    cleanup(keepLoadedFonts?: boolean): Promise<void>;
    destroy?(): Promise<void>;
  }

  export function definePDFJSModule(loader: () => Promise<unknown>): void;
  export function getDocumentProxy(data: Uint8Array): Promise<PdfDocumentProxyLike>;
  export function extractTextItems(
    source: Uint8Array | PdfDocumentProxyLike,
  ): Promise<{
    totalPages: number;
    items: StructuredTextItem[][];
  }>;
}
