import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export class ErroApi extends Error {
  constructor(readonly status: number, detail: string) { super(detail); }
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  async solicitar<T = unknown>(caminho: string, corpo?: unknown): Promise<T> {
    const url = '/api/' + caminho;
    try {
      return await firstValueFrom(corpo === undefined
        ? this.http.get<T>(url)
        : this.http.post<T>(url, corpo, {
            headers: new HttpHeaders({ 'Idempotency-Key': crypto.randomUUID() }),
          }));
    } catch (erro) {
      if (erro instanceof HttpErrorResponse) {
        const msg: unknown = erro.error?.erro;
        throw new ErroApi(erro.status, typeof msg === 'string' ? msg : 'Confira os dados e tente novamente.');
      }
      throw erro;
    }
  }
}
