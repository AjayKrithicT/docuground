import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
]);

const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'content-encoding',
  'content-length',
  'set-cookie',
]);

interface NodeFetchRequestInit extends RequestInit {
  duplex?: 'half';
}

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

function getBackendBaseUrl(): string {
  const configured = process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:4000';
  return configured.replace(/\/+$/, '');
}

async function proxyRequest(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const { path } = await context.params;
  const targetPath = path.join('/');
  const targetUrl = `${getBackendBaseUrl()}/api/${targetPath}${request.nextUrl.search}`;

  const forwardedHeaders = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_REQUEST_HEADERS.has(key.toLowerCase())) {
      forwardedHeaders.set(key, value);
    }
  });

  const requestInit: NodeFetchRequestInit = {
    method: request.method,
    headers: forwardedHeaders,
    redirect: 'manual',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD' && request.body !== null) {
    requestInit.body = request.body;
    requestInit.duplex = 'half';
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(targetUrl, requestInit);
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : 'Unknown proxy error';
    console.error('Upstream API proxy request failed:', detail);
    return NextResponse.json(
      {
        error: {
          code: 'BAD_GATEWAY',
          message: 'Upstream API service is unavailable.',
        },
      },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers();
  upstreamResponse.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_RESPONSE_HEADERS.has(key.toLowerCase())) {
      responseHeaders.append(key, value);
    }
  });

  for (const setCookieHeader of upstreamResponse.headers.getSetCookie()) {
    responseHeaders.append('set-cookie', setCookieHeader);
  }

  if (upstreamResponse.status === 204 || upstreamResponse.status === 304) {
    return new NextResponse(null, {
      status: upstreamResponse.status,
      headers: responseHeaders,
    });
  }

  return new NextResponse(upstreamResponse.body, {
    status: upstreamResponse.status,
    headers: responseHeaders,
  });
}

export async function GET(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function POST(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function PUT(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  return proxyRequest(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  return proxyRequest(request, context);
}
