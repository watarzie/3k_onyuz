import { HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, Subject, tap } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { API } from '../constants/api-endpoints';
import {
  BildirimAbonelikAyariDto,
  BildirimAbonelikleriniGuncelleRequest,
  BildirimDto,
  BildirimListeDto,
  BildirimListeFiltre,
  BildirimOzetDto,
} from '../../shared/models';
import { ApiResult } from '../../shared/models/common.model';
import { BaseApiService } from './base-api.service';
import { BildirimSesiService } from './bildirim-sesi.service';

@Injectable({ providedIn: 'root' })
export class BildirimService {
  private readonly api = inject(BaseApiService);
  private readonly auth = inject(AuthService);
  private readonly bildirimSesi = inject(BildirimSesiService);
  private readonly approvalUpdateSource = new Subject<void>();
  private readonly reconnectSource = new Subject<void>();
  private readonly notificationUpdateSource = new Subject<void>();
  private readonly permissionUpdateSource = new Subject<void>();

  private sseController: AbortController | null = null;
  private sseConnecting = false;
  private sseConnectionId = 0;
  private sseRetryCount = 0;
  private hasConnectedOnce = false;
  private initialUnreadFallbackLoaded = false;
  private readonly maxSseRetries = 10;
  /**
   * Görülen en büyük okunmamış bildirim kimliği; `null` iken sıradaki liste sessiz tabandır.
   * Liste en yeniden eskiye ilk 20 kayıttır: okundu işaretlenince alttan kayan eski bildirim
   * yeni sayılmasın diye "görülmemiş" kimlik, bu değerden büyük kimliktir.
   */
  private enBuyukGorulenBildirimId: number | null = null;

  readonly bildirimler = signal<BildirimDto[]>([]);
  readonly toplamOkunmamis = signal(0);
  readonly loading = signal(false);
  readonly onayGuncellendi$ = this.approvalUpdateSource.asObservable();
  readonly bildirimGuncellendi$ = this.notificationUpdateSource.asObservable();
  readonly yetkiGuncellendi$ = this.permissionUpdateSource.asObservable();
  /** SSE yeniden bağlandı; sonraki ilk görüntü (ör. onay sayısı) sessiz taban sayılır. */
  readonly yenidenBaglandi$ = this.reconnectSource.asObservable();
  readonly bildirimVarMi = computed(() => this.toplamOkunmamis() > 0);

  loadUnread(limit = 20): void {
    this.okunmamislariYukle(limit, false);
  }

  private okunmamislariYukle(limit: number, sseOlayindan: boolean): void {
    this.loading.set(true);
    this.api.get<BildirimOzetDto>(`${API.BILDIRIM.OKUNMAMIS}?limit=${limit}`).subscribe(res => {
      this.loading.set(false);
      if (!res.isSuccess || !res.value) return;

      const bildirimler = res.value.bildirimler ?? [];
      this.yeniBildirimSesiniDegerlendir(bildirimler, sseOlayindan);
      this.bildirimler.set(bildirimler);
      this.toplamOkunmamis.set(res.value.toplamOkunmamis ?? 0);
    });
  }

  /** Yalnız SSE bildirim olayından sonra, daha önce görülmemiş bir bildirim belirince çan çalar. */
  private yeniBildirimSesiniDegerlendir(bildirimler: BildirimDto[], sseOlayindan: boolean): void {
    const enBuyuk = bildirimler.reduce((deger, bildirim) => Math.max(deger, bildirim.id), 0);
    const onceki = this.enBuyukGorulenBildirimId;
    this.enBuyukGorulenBildirimId = Math.max(onceki ?? 0, enBuyuk);
    if (onceki !== null && sseOlayindan && enBuyuk > onceki) this.bildirimSesi.cal();
  }

  markAsRead(bildirimId: number): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.BILDIRIM.OKUNDU(bildirimId), {}).pipe(
      tap(res => {
        if (!res.isSuccess) return;
        this.bildirimler.update(items => items.filter(item => item.id !== bildirimId));
        this.toplamOkunmamis.update(value => Math.max(value - 1, 0));
      })
    );
  }

  markAllAsRead(): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.BILDIRIM.TUMUNU_OKUNDU, {}).pipe(
      tap(res => {
        if (!res.isSuccess) return;
        this.bildirimler.set([]);
        this.toplamOkunmamis.set(0);
      })
    );
  }

  getBildirimler(filtre: BildirimListeFiltre): Observable<ApiResult<BildirimListeDto>> {
    let params = new HttpParams()
      .set('durum', filtre.durum)
      .set('sayfa', filtre.sayfa)
      .set('sayfaBoyutu', filtre.sayfaBoyutu);

    if (filtre.baslangicTarihi) params = params.set('baslangicTarihi', filtre.baslangicTarihi);
    if (filtre.bitisTarihi) params = params.set('bitisTarihi', filtre.bitisTarihi);
    if (filtre.tipId != null) params = params.set('tipId', filtre.tipId);
    if (filtre.arama?.trim()) params = params.set('arama', filtre.arama.trim());

    return this.api.get<BildirimListeDto>(API.BILDIRIM.LIST, { params });
  }

  getBildirimDetayi(bildirimId: number): Observable<ApiResult<BildirimDto>> {
    return this.api.get<BildirimDto>(API.BILDIRIM.DETAY(bildirimId));
  }

  getAbonelikAyarlari(): Observable<ApiResult<BildirimAbonelikAyariDto[]>> {
    return this.api.get<BildirimAbonelikAyariDto[]>(API.BILDIRIM.ABONELIK_AYARLARI);
  }

  updateAbonelikAyarlari(
    request: BildirimAbonelikleriniGuncelleRequest
  ): Observable<ApiResult<unknown>> {
    return this.api.put<unknown>(API.BILDIRIM.ABONELIK_AYARLARI, request);
  }

  connectToStream(): void {
    if (this.sseController || this.sseConnecting) return;
    const token = this.auth.getToken();
    if (!token) return;

    this.sseRetryCount = 0;
    this.sseConnecting = true;
    this.sseController = new AbortController();
    const connectionId = ++this.sseConnectionId;

    import('@microsoft/fetch-event-source').then(({ fetchEventSource }) => {
      if (connectionId !== this.sseConnectionId || !this.sseController) {
        if (connectionId === this.sseConnectionId) this.sseConnecting = false;
        return;
      }

      fetchEventSource(API.ONAY.SSE_STREAM, {
        method: 'GET',
        openWhenHidden: true,
        headers: { Authorization: `Bearer ${token}` },
        signal: this.sseController.signal,
        onopen: async response => {
          if (connectionId !== this.sseConnectionId || !this.sseController) return;

          this.sseConnecting = false;
          if (!response.ok) throw new Error(`SSE connection failed: ${response.status}`);

          this.baglantiAcildi();
        },
        onmessage: event => this.sseOlayiniIsle(event.event),
        onclose: () => {
          if (connectionId === this.sseConnectionId && this.sseController) {
            throw new Error('SSE connection closed unexpectedly');
          }
        },
        onerror: error => {
          if (connectionId !== this.sseConnectionId || !this.sseController) return;

          this.sseConnecting = false;
          this.sseRetryCount++;

          this.loadInitialUnreadFallback();

          console.error(`SSE Error (${this.sseRetryCount}/${this.maxSseRetries}):`, error);
          if (this.sseRetryCount >= this.maxSseRetries) {
            this.disconnectStream();
            throw error;
          }
          return Math.min(this.sseRetryCount * 1000, 10000);
        },
      }).catch(error => {
        if (connectionId !== this.sseConnectionId) return;

        this.sseConnecting = false;
        this.loadInitialUnreadFallback();
        if (this.sseController) {
          console.error('SSE bağlantısı kurulamadı.', error);
          this.sseController = null;
        }
      });
    }).catch(error => {
      if (connectionId !== this.sseConnectionId) return;

      this.sseConnecting = false;
      this.loadInitialUnreadFallback();
      this.sseController = null;
      console.error('SSE istemcisi yüklenemedi.', error);
    });
  }

  /**
   * SSE bağlantısı açıldı (ilk kez ya da yeniden); bağlantı istemcisinden çağrılır.
   * @internal Yalnız bu servis ve spec'i içindir; ekranlar çağırmaz.
   */
  baglantiAcildi(): void {
    const isReconnect = this.hasConnectedOnce;
    this.hasConnectedOnce = true;
    this.sseRetryCount = 0;
    // Bağlantı sonrası ilk liste sessiz tabandır: kapalıyken gelenler için çan çalmaz.
    this.enBuyukGorulenBildirimId = null;
    this.loadUnread();

    if (isReconnect) {
      this.reconnectSource.next();
      // SSE bağlantısı kapalıyken kaçmış olabilecek olayları sunucudaki
      // güncel snapshot üzerinden ilgili ekranlara yeniden sorgulatır.
      this.notificationUpdateSource.next();
      this.approvalUpdateSource.next();
      this.permissionUpdateSource.next();
    }
  }

  /**
   * SSE olayını işler; bağlantı istemcisinden çağrılır.
   * @internal Yalnız bu servis ve spec'i içindir; ekranlar çağırmaz.
   */
  sseOlayiniIsle(olay: string): void {
    this.sseRetryCount = 0;
    if (olay === 'notification_update') {
      // Okundu işaretleme de bu olayı üretir; çanı yalnız yeni kimlik çaldırır.
      this.okunmamislariYukle(20, true);
      this.notificationUpdateSource.next();
    }
    if (olay === 'approval_update') this.approvalUpdateSource.next();
    if (olay === 'permission_update') this.permissionUpdateSource.next();
  }

  private loadInitialUnreadFallback(): void {
    if (this.hasConnectedOnce || this.initialUnreadFallbackLoaded) return;

    // İlk SSE bağlantısı kurulamazsa zil sayacını bağlantıya bağımlı bırakma.
    this.initialUnreadFallbackLoaded = true;
    this.loadUnread();
  }

  disconnectStream(): void {
    this.sseConnectionId++;
    this.sseConnecting = false;
    this.sseRetryCount = 0;
    this.hasConnectedOnce = false;
    this.initialUnreadFallbackLoaded = false;
    this.enBuyukGorulenBildirimId = null;
    this.sseController?.abort();
    this.sseController = null;
  }
}
