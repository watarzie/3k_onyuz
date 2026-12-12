import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import {
  NgApexchartsModule,
  ApexAxisChartSeries,
  ApexChart,
  ApexDataLabels,
  ApexFill,
  ApexGrid,
  ApexLegend,
  ApexMarkers,
  ApexStroke,
  ApexTooltip,
  ApexXAxis,
  ApexYAxis,
} from 'ng-apexcharts';
import { TranslationService } from '../../../core/services/translation.service';
import { DashboardHaftalikEgilimDto } from '../../../shared/models/dashboard.model';
import { haftaEtiketi } from '../ortak/pano-gorunum';
import { koyuTemaSinyali } from '../ortak/koyu-tema';

/** Seri renkleri: açık ve koyu zeminde ayrı ayrı renk körlüğü denetiminden geçti (pano.scss başlığı). */
const RENKLER = {
  acik: { kapanan: '#0E7A4E', sevk: '#3584FC', eksen: '#5B6B80', cizgi: '#EEF1F5' },
  koyu: { kapanan: '#2FAE78', sevk: '#5B9DFF', eksen: '#8695AA', cizgi: '#1A2540' },
} as const;

/**
 * Son 12 haftada kapanan ve sevk edilen sandık sayısı. Tek eksen (ikisi de sandık adedi); kapanan alan, sevk edilen
 * işaretli çizgi: renk dışında ikinci ayırt edici (koyu temada mavi/yeşil tritan farkı düşük).
 */
@Component({
  selector: 'app-operasyon-nabzi',
  standalone: true,
  imports: [NgApexchartsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './operasyon-nabzi.component.html',
  styleUrls: ['../ortak/pano.scss', './operasyon-nabzi.component.scss'],
})
export class OperasyonNabziComponent {
  private readonly translation = inject(TranslationService);
  private readonly koyu = koyuTemaSinyali();

  readonly egilim = input.required<DashboardHaftalikEgilimDto[]>();

  protected t(anahtar: string): string {
    return this.translation.translate(`PANO.${anahtar}`);
  }

  private readonly renk = computed(() => (this.koyu() ? RENKLER.koyu : RENKLER.acik));

  protected readonly toplamKapanan = computed(() => this.egilim().reduce((t, h) => t + h.kapananSandik, 0));
  protected readonly toplamSevk = computed(() => this.egilim().reduce((t, h) => t + h.sevkEdilenSandik, 0));
  /** Son öge sürmekte olan haftadır; ortalama yalnız tamamlanmış haftalardan alınır. */
  protected readonly haftalikOrtalama = computed(() => {
    const tamam = this.egilim().slice(0, -1);
    return tamam.length ? Math.round(tamam.reduce((t, h) => t + h.kapananSandik, 0) / tamam.length) : 0;
  });
  protected readonly bos = computed(() => this.toplamKapanan() === 0 && this.toplamSevk() === 0);

  /** Tablo görünümü (ekran okuyucu ve renk ayırt edemeyen kullanıcı için). */
  protected readonly satirlar = computed(() => {
    const dil = this.translation.currentLang();
    const son = this.egilim().length - 1;
    return this.egilim().map((h, i) => ({
      anahtar: h.haftaBaslangici,
      etiket: i === son ? this.t('NABIZ.BU_HAFTA') : haftaEtiketi(h.haftaBaslangici, dil),
      kapanan: h.kapananSandik,
      sevk: h.sevkEdilenSandik,
    }));
  });

  protected readonly series = computed<ApexAxisChartSeries>(() => [
    { name: this.t('NABIZ.KAPANAN'), type: 'area', data: this.egilim().map((h) => h.kapananSandik) },
    { name: this.t('NABIZ.SEVK'), type: 'line', data: this.egilim().map((h) => h.sevkEdilenSandik) },
  ]);

  protected readonly chart = computed<ApexChart>(() => ({
    type: 'line',
    height: 290,
    fontFamily: 'Inter, sans-serif',
    toolbar: { show: false },
    zoom: { enabled: false },
    parentHeightOffset: 0,
    animations: { enabled: true, speed: 450 },
    background: 'transparent',
  }));

  protected readonly colors = computed(() => [this.renk().kapanan, this.renk().sevk]);

  protected readonly stroke: ApexStroke = { curve: 'smooth', width: [2, 2], dashArray: [0, 0] };

  protected readonly fill = computed<ApexFill>(() => ({
    type: ['gradient', 'solid'],
    gradient: { shadeIntensity: 0, opacityFrom: this.koyu() ? 0.3 : 0.22, opacityTo: 0.02, stops: [0, 95] },
  }));

  protected readonly markers: ApexMarkers = {
    size: [0, 4],
    strokeWidth: 2,
    strokeColors: 'transparent',
    hover: { size: 6 },
  };

  protected readonly xaxis = computed<ApexXAxis>(() => ({
    categories: this.satirlar().map((s) => s.etiket),
    axisBorder: { show: false },
    axisTicks: { show: false },
    tooltip: { enabled: false },
    labels: { style: { colors: this.renk().eksen, fontSize: '12px' }, rotate: 0, hideOverlappingLabels: true },
  }));

  protected readonly yaxis = computed<ApexYAxis>(() => ({
    min: 0,
    forceNiceScale: true,
    tickAmount: 4,
    labels: {
      style: { colors: this.renk().eksen, fontSize: '12px' },
      formatter: (v: number) => (Number.isFinite(v) ? Math.round(v).toLocaleString('tr-TR') : ''),
    },
  }));

  protected readonly grid = computed<ApexGrid>(() => ({
    borderColor: this.renk().cizgi,
    strokeDashArray: 4,
    padding: { left: 8, right: 8, top: -8 },
    xaxis: { lines: { show: false } },
  }));

  protected readonly tooltip = computed<ApexTooltip>(() => ({
    shared: true,
    intersect: false,
    theme: this.koyu() ? 'dark' : 'light',
    y: { formatter: (v: number) => `${(v ?? 0).toLocaleString('tr-TR')} ${this.t('NABIZ.SANDIK')}` },
  }));

  protected readonly legend: ApexLegend = { show: false };
  protected readonly dataLabels: ApexDataLabels = { enabled: false };
}
