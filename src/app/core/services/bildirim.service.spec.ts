import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { BildirimDto, BildirimOzetDto, BildirimTipi } from '../../shared/models';
import { ApiResult } from '../../shared/models/common.model';
import { BaseApiService } from './base-api.service';
import { BildirimSesiService } from './bildirim-sesi.service';
import { BildirimService } from './bildirim.service';

function bildirim(id: number): BildirimDto {
  return {
    id,
    tipId: BildirimTipi.CekiRevizyonuYuklendi,
    baslik: `Bildirim ${id}`,
    mesaj: '',
    olusturulmaTarihi: '2026-12-04T10:00:00',
    okunduMu: false,
  };
}

describe('BildirimService bildirim sesi', () => {
  let servis: BildirimService;
  let ses: jasmine.SpyObj<BildirimSesiService>;
  let okunmamislar: number[];

  beforeEach(() => {
    okunmamislar = [];
    ses = jasmine.createSpyObj<BildirimSesiService>('BildirimSesiService', ['cal']);
    const api = {
      get: () => {
        const ozet: BildirimOzetDto = {
          toplamOkunmamis: okunmamislar.length,
          bildirimler: okunmamislar.map(bildirim),
        };
        return of({ isSuccess: true, value: ozet } as ApiResult<BildirimOzetDto>);
      },
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: BaseApiService, useValue: api },
        { provide: AuthService, useValue: { getToken: () => null } },
        { provide: BildirimSesiService, useValue: ses },
      ],
    });
    servis = TestBed.inject(BildirimService);
  });

  it('bağlantı sonrası ilk liste sessiz tabandır', () => {
    okunmamislar = [3, 2, 1];
    servis.baglantiAcildi();
    expect(servis.bildirimler().length).toBe(3);
    expect(ses.cal).not.toHaveBeenCalled();
  });

  it('yeni bildirim kimliği belirince bir kez çalar; aynı liste tekrar gelince çalmaz', () => {
    okunmamislar = [2, 1];
    servis.baglantiAcildi();

    okunmamislar = [3, 2, 1];
    servis.sseOlayiniIsle('notification_update');
    expect(ses.cal).toHaveBeenCalledTimes(1);

    servis.sseOlayiniIsle('notification_update');
    expect(ses.cal).toHaveBeenCalledTimes(1);
  });

  it('okundu işaretlemenin ürettiği olayda ve alttan kayan eski bildirimde çalmaz', () => {
    okunmamislar = [5, 4];
    servis.baglantiAcildi();

    okunmamislar = [4, 1];
    servis.sseOlayiniIsle('notification_update');
    okunmamislar = [];
    servis.sseOlayiniIsle('notification_update');
    expect(ses.cal).not.toHaveBeenCalled();

    okunmamislar = [6];
    servis.sseOlayiniIsle('notification_update');
    expect(ses.cal).toHaveBeenCalledTimes(1);
  });

  it('açılır menü yüklemesi ve yeniden bağlanma sessizdir', () => {
    okunmamislar = [1];
    servis.baglantiAcildi();

    okunmamislar = [2, 1];
    servis.loadUnread();
    okunmamislar = [3, 2, 1];
    servis.baglantiAcildi();
    expect(ses.cal).not.toHaveBeenCalled();
  });

  it('yeniden bağlanınca onay sayısı tabanı için olayı onay yenilemesinden önce yayınlar', () => {
    const sira: string[] = [];
    servis.yenidenBaglandi$.subscribe(() => sira.push('yeniden'));
    servis.onayGuncellendi$.subscribe(() => sira.push('onay'));

    servis.baglantiAcildi();
    expect(sira).toEqual([]);
    servis.baglantiAcildi();
    expect(sira).toEqual(['yeniden', 'onay']);
  });

  it('onay olayı bildirim sesini çalmaz', () => {
    servis.baglantiAcildi();
    servis.sseOlayiniIsle('approval_update');
    expect(ses.cal).not.toHaveBeenCalled();
  });
});
