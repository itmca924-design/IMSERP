import { Injectable, inject } from '@angular/core';
import { ActivatedRoute, NavigationExtras, ParamMap, Router } from '@angular/router';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class SecureRouteStateService {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  private getSessionSecret(): string {
    const user = this.authService.currentUser();
    const tenantId = user?.tenantId || 'default-tenant';
    const userId = user?.userId || user?.username || 'session';
    return `IMSERP::${tenantId}::${userId}`;
  }

  private fnv1aHash(input: string): string {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (ch + (i & 0xff));
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).padStart(12, '0');
  }

  private xorTransform(bytes: Uint8Array, secret: string): Uint8Array {
    const secretBytes = new TextEncoder().encode(secret);
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) {
      const k = secretBytes[i % secretBytes.length] ^ ((i * 31) & 0xff);
      out[i] = bytes[i] ^ k;
    }
    return out;
  }

  private toBase64Url(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  private fromBase64Url(token: string): Uint8Array | null {
    try {
      const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    } catch {
      return null;
    }
  }

  /**
   * Serializes, XOR-obfuscates, and signs route parameters into a tamper-evident token.
   */
  encode(payload: Record<string, unknown>): string {
    const secret = this.getSessionSecret();
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined && v !== null && v !== '') {
        cleaned[k] = v;
      }
    }
    const json = JSON.stringify(cleaned);
    const sig = this.fnv1aHash(`${secret}::${json}`);
    const envelope = JSON.stringify({ d: json, s: sig });
    const encrypted = this.xorTransform(new TextEncoder().encode(envelope), secret);
    return this.toBase64Url(encrypted);
  }

  /**
   * Decodes and verifies a signed route token. Returns null if tampered or invalid.
   */
  decode<T extends Record<string, any>>(token?: string | null): T | null {
    if (!token || typeof token !== 'string') return null;
    const raw = this.fromBase64Url(token.trim());
    if (!raw || raw.length === 0) return null;

    const secret = this.getSessionSecret();
    try {
      const decrypted = this.xorTransform(raw, secret);
      const envelopeJson = new TextDecoder().decode(decrypted);
      const parsed = JSON.parse(envelopeJson) as { d?: string; s?: string };
      if (!parsed || typeof parsed.d !== 'string' || typeof parsed.s !== 'string') {
        return null;
      }
      const expectedSig = this.fnv1aHash(`${secret}::${parsed.d}`);
      if (parsed.s !== expectedSig) {
        return null;
      }
      return JSON.parse(parsed.d) as T;
    } catch {
      return null;
    }
  }

  params(payload: Record<string, unknown>): { ctx: string } {
    return { ctx: this.encode(payload) };
  }

  navigate(commands: any[], payload?: Record<string, unknown>, extras?: NavigationExtras): Promise<boolean> {
    const hasKeys = payload && Object.values(payload).some(v => v !== undefined && v !== null && v !== '');
    return this.router.navigate(commands, {
      ...extras,
      queryParams: hasKeys ? { ctx: this.encode(payload!) } : undefined
    });
  }

  clear(route: ActivatedRoute): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: route,
      queryParams: {},
      replaceUrl: true
    });
  }

  /**
   * Reads signed `ctx` from queryParams object; strips tampered/raw sensitive params automatically.
   */
  readParams<T extends Record<string, any>>(
    rawParams: Record<string, any>,
    route: ActivatedRoute,
    blockedRawKeys: string[] = []
  ): T | null {
    const token = rawParams?.['ctx'];
    if (token) {
      const decoded = this.decode<T>(token);
      if (!decoded) {
        this.clear(route);
        return null;
      }
      return decoded;
    }
    if (blockedRawKeys.some(k => rawParams?.[k] !== undefined && rawParams?.[k] !== null && rawParams?.[k] !== '')) {
      this.clear(route);
    }
    return null;
  }

  /**
   * Reads signed `ctx` from snapshot ParamMap; strips tampered/raw sensitive params automatically.
   */
  readParamMap<T extends Record<string, any>>(
    paramMap: ParamMap,
    route: ActivatedRoute,
    blockedRawKeys: string[] = []
  ): T | null {
    const token = paramMap.get('ctx');
    if (token) {
      const decoded = this.decode<T>(token);
      if (!decoded) {
        this.clear(route);
        return null;
      }
      return decoded;
    }
    if (blockedRawKeys.some(k => paramMap.has(k))) {
      this.clear(route);
    }
    return null;
  }
}
