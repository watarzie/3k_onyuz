import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from './base-api.service';
import { API } from '../constants/api-endpoints';
import {
  ApiResult,
  DashboardGenelBakisDto,
  DashboardOzetDto,
  DashboardPagedResultDto,
  DashboardProjeFilterOptionDto,
  DashboardProjeItemDto,
  DashboardProjeSandikDurumDto,
  DashboardSahayaAktarilanSandikDto,
  DashboardSandikDrillDownDto,
} from '../../shared/models/index';

/**
 * DashboardController — hepsi `dashboard` R ister; sayılar yalnız kullanıcının okuyabildiği proje tiplerinden ve
 * görünen projelerden gelir (Y-21):
 *  GET /api/dashboard/genel-bakis                         (bölümler izne göre null)
 *  GET /api/dashboard/ozet
 *  GET /api/dashboard/projeler                            (sayfalı)
 *  GET /api/dashboard/sahaya-aktarilan-sandiklar          (sayfalı)
 *  GET /api/dashboard/proje-secenekleri                   (üst-N)
 *  GET /api/dashboard/projeler/{id}/sandik-durumlari
 *  GET /api/dashboard/projeler/{id}/sandiklar             (sayfalı)
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private api = inject(BaseApiService);

  genelBakis(): Observable<ApiResult<DashboardGenelBakisDto>> {
    return this.api.get<DashboardGenelBakisDto>(API.DASHBOARD.GENEL_BAKIS);
  }

  ozet(): Observable<ApiResult<DashboardOzetDto>> {
    return this.api.get<DashboardOzetDto>(API.DASHBOARD.OZET);
  }

  projeler(
    page: number,
    pageSize: number,
    projeTipiId: number | null,
  ): Observable<ApiResult<DashboardPagedResultDto<DashboardProjeItemDto>>> {
    return this.api.get(API.DASHBOARD.PROJELER(page, pageSize, projeTipiId));
  }

  sahayaAktarilanSandiklar(
    page: number,
    pageSize: number,
    projeId: number | null,
  ): Observable<ApiResult<DashboardPagedResultDto<DashboardSahayaAktarilanSandikDto>>> {
    return this.api.get(API.DASHBOARD.SAHAYA_AKTARILAN_SANDIKLAR(page, pageSize, projeId));
  }

  projeSecenekleri(
    searchTerm: string,
    projeTipiId: number | null,
    sadeceSandikAktarimli: boolean,
    take = 30,
  ): Observable<ApiResult<DashboardProjeFilterOptionDto[]>> {
    return this.api.get(API.DASHBOARD.PROJE_SECENEKLERI(searchTerm, projeTipiId, sadeceSandikAktarimli, take));
  }

  projeSandikDurumlari(projeId: number): Observable<ApiResult<DashboardProjeSandikDurumDto>> {
    return this.api.get(API.DASHBOARD.PROJE_SANDIK_DURUMLARI(projeId));
  }

  projeDurumSandiklari(
    projeId: number,
    durumId: number,
    page: number,
    pageSize: number,
    searchTerm: string,
  ): Observable<ApiResult<DashboardPagedResultDto<DashboardSandikDrillDownDto>>> {
    return this.api.get(API.DASHBOARD.PROJE_DURUM_SANDIKLARI(projeId, durumId, page, pageSize, searchTerm));
  }
}
