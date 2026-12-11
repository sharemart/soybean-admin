<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Timer,
  TrendingUp,
  Users,
  Wrench
} from 'lucide-vue-next';
import { request } from '@/service/request';
import { exportCompanyUsage, exportCompanyUsageStatus, getCompanyUsage } from '@/service/api/dashboard/dashboard';
import type {
  CompanyMaintainListItem,
  CompanyUsageItem,
  ExportCompanyUsageStatus,
  GetCompanyUsageParams
} from '@/service/api/dashboard/dashboard.d';
import { fetchPersonnelWorkload } from '@/service/api/screen/screen';
import type { PersonnelWorkloadItem } from '@/service/api/screen/screen.d';
import CustomSelect from '@/components/selectOption/CustomSelect.vue';

// ====================== 筛选状态 ======================
const activeTab = ref<'usage' | 'maintain' | 'workload'>('usage');
const startDate = ref('');
const endDate = ref('');
const companyFilter = ref<number | ''>('');
const searchKeyword = ref('');
const currentPage = ref(1);
const pageSize = ref(10);

// ====================== API 数据状态 ======================
const usageList = ref<CompanyUsageItem[]>([]);
const maintainList = ref<CompanyMaintainListItem[]>([]);
const workloadList = ref<PersonnelWorkloadItem[]>([]);
const workloadRange = ref({ start_date: '', end_date: '' });
const loading = ref(false);
const workloadLoading = ref(false);
const error = ref('');
const workloadError = ref('');
let workloadSession = 0;

function buildQueryParams(): GetCompanyUsageParams {
  const params: GetCompanyUsageParams = {};
  if (startDate.value) params.start_date = startDate.value;
  if (endDate.value) params.end_date = endDate.value;
  if (companyFilter.value !== '') params.company_id = companyFilter.value;
  return params;
}

async function loadWorkload(params: GetCompanyUsageParams) {
  workloadSession += 1;
  const session = workloadSession;
  workloadLoading.value = true;
  try {
    const res = await fetchPersonnelWorkload(params);
    if (session !== workloadSession) return;
    if (res.error || res.data?.code !== 2000 || !res.data.data) {
      workloadError.value = res.data?.message || res.error?.message || '获取人员工作量失败';
      return;
    }
    workloadError.value = '';
    workloadList.value = res.data.data.list || [];
    workloadRange.value = {
      start_date: res.data.data.start_date || '',
      end_date: res.data.data.end_date || ''
    };
  } catch (e: any) {
    if (session !== workloadSession) return;
    workloadError.value = e?.message || '获取人员工作量失败';
  } finally {
    if (session === workloadSession) workloadLoading.value = false;
  }
}

// ====================== 获取数据 ======================
async function fetchData() {
  loading.value = true;
  error.value = '';
  try {
    const params = buildQueryParams();
    const [res] = await Promise.all([getCompanyUsage(params), loadWorkload(params)]);
    console.log('获取维保公司使用统计', res);

    if (res.data?.code === 2000) {
      usageList.value = res.data.data.usage_list || [];
      maintainList.value = res.data.data.maintain_list || [];
    } else {
      error.value = res.data?.message || '获取数据失败';
    }
  } catch (e: any) {
    error.value = e?.message || '网络请求失败';
  } finally {
    loading.value = false;
  }
}

// ====================== 公司筛选选项 ======================
const companyOptions = computed(() => {
  const seen = new Set<number>();
  return usageList.value
    .filter(item => {
      if (seen.has(item.company_id)) return false;
      seen.add(item.company_id);
      return true;
    })
    .map(item => ({
      label: item.company_name,
      value: item.company_id
    }));
});

// ====================== 过滤后的列表 ======================
const filteredUsageList = computed(() => {
  let list = usageList.value;
  if (companyFilter.value !== '') {
    list = list.filter(item => item.company_id === companyFilter.value);
  }
  if (searchKeyword.value) {
    const kw = searchKeyword.value.toLowerCase();
    list = list.filter(item => item.company_name.toLowerCase().includes(kw));
  }
  return list;
});

const filteredMaintainList = computed(() => {
  let list = maintainList.value;
  if (companyFilter.value !== '') {
    list = list.filter(item => item.company_id === companyFilter.value);
  }
  if (searchKeyword.value) {
    const kw = searchKeyword.value.toLowerCase();
    list = list.filter(item => item.company_name.toLowerCase().includes(kw));
  }
  return list;
});

const filteredWorkloadList = computed(() => {
  let list = workloadList.value;
  if (searchKeyword.value) {
    const kw = searchKeyword.value.toLowerCase();
    list = list.filter(
      item =>
        (item.realname || '').toLowerCase().includes(kw) ||
        String(item.phone || '')
          .toLowerCase()
          .includes(kw)
    );
  }
  return list;
});

// ====================== 分页 ======================
const usageTotal = computed(() => filteredUsageList.value.length);
const maintainTotal = computed(() => filteredMaintainList.value.length);
const workloadTotal = computed(() => filteredWorkloadList.value.length);
const activeTotal = computed(() => {
  if (activeTab.value === 'usage') return usageTotal.value;
  if (activeTab.value === 'maintain') return maintainTotal.value;
  return workloadTotal.value;
});
const totalPages = computed(() => Math.ceil(activeTotal.value / pageSize.value));

const paginatedUsageList = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredUsageList.value.slice(start, start + pageSize.value);
});

const paginatedMaintainList = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  console.log('paginatedMaintainList', filteredMaintainList.value.slice(start, start + pageSize.value));
  return filteredMaintainList.value.slice(start, start + pageSize.value);
});

const paginatedWorkloadList = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredWorkloadList.value.slice(start, start + pageSize.value);
});

// ====================== 汇总统计 ======================
const usageSummary = computed(() => {
  const list = filteredUsageList.value;
  return {
    totalCompanies: list.length,
    totalElevators: list.reduce((s, i) => s + i.elevator_total, 0),
    totalHazard: list.reduce((s, i) => s + i.pushed_hazard_elev, 0),
    totalRepair: list.reduce((s, i) => s + i.repair_elev, 0),
    totalMaintainDone: list.reduce((s, i) => s + i.maintain_done_elev, 0),
    totalMaintainOverdue: list.reduce((s, i) => s + i.maintain_overdue_elev, 0)
  };
});

const maintainSummary = computed(() => {
  const list = filteredMaintainList.value;
  const totalBills = list.reduce((s, i) => s + i.bill_cnt, 0);
  const totalDone = list.reduce((s, i) => s + i.done_cnt, 0);
  return {
    totalCompanies: list.length,
    totalElevators: list.reduce((s, i) => s + i.elevator_total, 0),
    totalBills,
    totalDone,
    totalPending: list.reduce((s, i) => s + i.pending_cnt, 0),
    totalDoing: list.reduce((s, i) => s + i.doing_cnt, 0),
    totalOverdue: list.reduce((s, i) => s + i.overdue_cnt, 0),
    avgCompletionRate: totalBills > 0 ? ((totalDone / totalBills) * 100).toFixed(1) : '0'
  };
});

const workloadSummary = computed(() => {
  const list = filteredWorkloadList.value;
  const totalTasks = list.reduce((s, i) => s + i.total, 0);
  const totalCompleted = list.reduce((s, i) => s + i.completed, 0);
  const durationWeight = list.reduce((s, i) => s + (i.completed > 0 ? i.completed : 0), 0);
  const avgDuration = durationWeight
    ? list.reduce((s, i) => s + (i.completed > 0 ? i.avg_duration_minutes * i.completed : 0), 0) / durationWeight
    : 0;
  return {
    staffCount: list.length,
    totalTasks,
    totalCompleted,
    totalInProgress: list.reduce((s, i) => s + i.in_progress, 0),
    totalOverdue: list.reduce((s, i) => s + i.overdue, 0),
    avgCompletionRate: totalTasks > 0 ? ((totalCompleted / totalTasks) * 100).toFixed(1) : '0',
    avgDuration: durationWeight > 0 ? avgDuration : null
  };
});

const displayStart = computed(() => {
  if (activeTab.value === 'workload' && workloadRange.value.start_date) return workloadRange.value.start_date;
  return startDate.value || '不限';
});

const displayEnd = computed(() => {
  if (activeTab.value === 'workload' && workloadRange.value.end_date) return workloadRange.value.end_date;
  return endDate.value || '不限';
});

// ====================== 辅助函数 ======================
const formatRate = (rate: number) => `${rate}%`;

const formatDuration = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) return '—';
  const total = Math.max(0, Math.round(Number(minutes)));
  if (total < 60) return `${total} 分钟`;
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  return mins ? `${hours}小时${mins}分` : `${hours}小时`;
};

const getRateColor = (rate: number) => {
  if (rate >= 90) return 'text-emerald-500';
  if (rate >= 60) return 'text-amber-500';
  if (rate > 0) return 'text-rose-500';
  return 'text-slate-400';
};

const isAbnormal = (val: number) => val > 0;

// ====================== 操作 ======================
const handleSearch = () => {
  currentPage.value = 1;
  fetchData();
};

const handleReset = () => {
  startDate.value = '';
  endDate.value = '';
  companyFilter.value = '';
  searchKeyword.value = '';
  currentPage.value = 1;
  fetchData();
};

const handlePageChange = (page: number) => {
  currentPage.value = page;
};

const EXPORT_DOWNLOAD_TIMEOUT = 5 * 60 * 1000;
const EXPORT_POLL_INTERVAL = 3000;

interface ExportTaskState {
  status: ExportCompanyUsageStatus;
  pdfCount: number;
  pdfTotal: number;
  error: string;
  excelSaved: boolean;
}

const exporting = ref(false);
const exportTask = ref<ExportTaskState | null>(null);
let exportPollTimer: ReturnType<typeof setTimeout> | null = null;
let activeExportTaskId = '';
let exportSession = 0;

const exportBusy = computed(() => exporting.value || exportTask.value?.status === 'processing');

const stopExportPoll = () => {
  exportSession += 1;
  if (exportPollTimer) {
    clearTimeout(exportPollTimer);
    exportPollTimer = null;
  }
  activeExportTaskId = '';
};

const downloadExportFile = async (fileUrl: string, fallbackName: string) => {
  const blobRes = await request({
    url: fileUrl,
    method: 'get',
    responseType: 'blob',
    timeout: EXPORT_DOWNLOAD_TIMEOUT
  });
  if (blobRes.error || !blobRes.data) {
    throw new Error(blobRes.error?.message || '文件下载失败');
  }
  const blob = blobRes.data as Blob;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileUrl.split('/').pop()?.split('?')[0] || fallbackName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const responseMessage = (res: {
  data?: { msg?: string; message?: string } | null;
  error?: { message?: string } | null;
}) => res.data?.msg || res.data?.message || res.error?.message || '';

const pollExportStatus = async (taskId: string) => {
  if (activeExportTaskId !== taskId) return;
  const res = await exportCompanyUsageStatus({ task_id: taskId });
  if (activeExportTaskId !== taskId) return;

  if (res.error || res.data?.code !== 2000 || !res.data.data) {
    exportTask.value = {
      status: 'failed',
      pdfCount: exportTask.value?.pdfCount ?? 0,
      pdfTotal: exportTask.value?.pdfTotal ?? 0,
      error: responseMessage(res) || '查询导出进度失败',
      excelSaved: exportTask.value?.excelSaved ?? false
    };
    stopExportPoll();
    return;
  }

  const data = res.data.data;
  exportTask.value = {
    status: data.status,
    pdfCount: data.pdf_count ?? 0,
    pdfTotal: data.pdf_total ?? 0,
    error: data.error || '',
    excelSaved: exportTask.value?.excelSaved ?? false
  };

  if (data.status === 'ready') {
    stopExportPoll();
    if (!data.file_url) {
      exportTask.value = { ...exportTask.value, status: 'failed', error: '压缩包地址为空' };
      return;
    }
    try {
      await downloadExportFile(data.file_url, 'company-usage.zip');
      exportTask.value = null;
      window.$message?.success('维保单压缩包已开始下载');
    } catch (e: any) {
      exportTask.value = {
        ...exportTask.value,
        status: 'failed',
        error: e?.message || '压缩包下载失败'
      };
    }
    return;
  }

  if (data.status === 'failed') {
    exportTask.value.error = data.error || '导出失败';
    stopExportPoll();
    return;
  }

  exportPollTimer = setTimeout(() => {
    pollExportStatus(taskId);
  }, EXPORT_POLL_INTERVAL);
};

const handleExport = async () => {
  if (exportBusy.value) return;
  stopExportPoll();
  const session = exportSession;
  exporting.value = true;
  exportTask.value = null;
  try {
    const params = buildQueryParams();
    const res = await exportCompanyUsage(params);
    if (session !== exportSession) return;
    if (res.error || res.data?.code !== 2000 || !res.data.data) {
      exportTask.value = {
        status: 'failed',
        pdfCount: 0,
        pdfTotal: 0,
        error: responseMessage(res) || '导出失败',
        excelSaved: false
      };
      return;
    }

    const data = res.data.data;
    if (data.status === 'failed' || data.error) {
      exportTask.value = {
        status: 'failed',
        pdfCount: data.pdf_count ?? 0,
        pdfTotal: data.pdf_total ?? 0,
        error: data.error || responseMessage(res) || '导出失败',
        excelSaved: false
      };
      return;
    }

    if (data.status === 'processing') {
      if (!data.task_id) {
        exportTask.value = {
          status: 'failed',
          pdfCount: data.pdf_count ?? 0,
          pdfTotal: data.pdf_total ?? 0,
          error: '未返回后台任务',
          excelSaved: false
        };
        return;
      }
      let excelSaved = false;
      if (data.excel_url) {
        try {
          await downloadExportFile(data.excel_url, 'company-usage.xlsx');
          excelSaved = true;
        } catch (e: any) {
          window.$message?.warning(e?.message || '统计表下载失败，压缩包完成后仍会自动下载');
        }
      }
      if (session !== exportSession) return;
      exportTask.value = {
        status: 'processing',
        pdfCount: data.pdf_count ?? 0,
        pdfTotal: data.pdf_total ?? 0,
        error: '',
        excelSaved
      };
      activeExportTaskId = data.task_id;
      exportPollTimer = setTimeout(() => {
        pollExportStatus(data.task_id);
      }, EXPORT_POLL_INTERVAL);
      return;
    }

    const fileUrl = data.file_url || data.excel_url;
    if (!fileUrl) {
      exportTask.value = {
        status: 'failed',
        pdfCount: data.pdf_count ?? 0,
        pdfTotal: data.pdf_total ?? 0,
        error: '未返回可下载文件',
        excelSaved: false
      };
      return;
    }
    await downloadExportFile(fileUrl, data.file_url ? 'company-usage.zip' : 'company-usage.xlsx');
    if (session !== exportSession) return;
    window.$message?.success('导出文件已开始下载');
  } catch (e: any) {
    if (session !== exportSession) return;
    exportTask.value = {
      status: 'failed',
      pdfCount: 0,
      pdfTotal: 0,
      error: e?.message || '导出请求失败',
      excelSaved: false
    };
  } finally {
    if (session === exportSession) exporting.value = false;
  }
};

// ====================== 初始化 & 日期变化自动查询 ======================
function getDefaultDateRange() {
  const now = new Date();
  const endDateObj = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startDateObj = new Date(endDateObj);
  startDateObj.setDate(startDateObj.getDate() - 15);

  const format = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  startDate.value = format(startDateObj);
  endDate.value = format(endDateObj);
}

onMounted(() => {
  getDefaultDateRange();
  fetchData();
});

onUnmounted(() => {
  stopExportPoll();
});

watch([startDate, endDate], () => {
  currentPage.value = 1;
  fetchData();
});

watch(companyFilter, () => {
  currentPage.value = 1;
  loadWorkload(buildQueryParams());
});

watch(searchKeyword, () => {
  currentPage.value = 1;
});

defineExpose({ handleSearch, handleReset });
</script>

<template>
  <div class="animate-in fade-in pb-20 text-left duration-500 space-y-6">
    <!-- ==================== 加载遮罩 ==================== -->
    <div
      v-if="loading"
      class="fixed inset-0 z-50 flex items-center justify-center bg-white/60 backdrop-blur-sm dark:bg-slate-950/60"
    >
      <div class="flex flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 shadow-xl dark:bg-slate-900">
        <Loader2 :size="32" class="animate-spin text-sky-500" />
        <span class="text-sm text-slate-500 font-bold">加载中...</span>
      </div>
    </div>

    <!-- ==================== 导出进度 ==================== -->
    <div
      v-if="exportTask"
      class="flex items-center gap-3 border rounded-2xl px-5 py-3"
      :class="
        exportTask.status === 'failed'
          ? 'border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30'
          : 'border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/30'
      "
    >
      <Loader2 v-if="exportTask.status === 'processing'" :size="18" class="shrink-0 animate-spin text-sky-500" />
      <AlertTriangle v-else :size="18" class="shrink-0 text-rose-500" />
      <span
        class="text-sm font-bold"
        :class="exportTask.status === 'failed' ? 'text-rose-600 dark:text-rose-400' : 'text-sky-700 dark:text-sky-300'"
      >
        <template v-if="exportTask.status === 'processing'">
          {{ exportTask.excelSaved ? '统计表已下载，' : '' }}维保单 PDF 后台生成中（{{ exportTask.pdfCount }}/{{
            exportTask.pdfTotal
          }}），完成后自动下载压缩包，请勿关闭此页面
          <br />
          <span class="text-xs text-slate-500 font-medium">
            如果长时间未下载，请检查浏览器是否拦截下载，或者手动下载
          </span>
        </template>
        <template v-else>{{ exportTask.error || '导出失败' }}</template>
      </span>
      <button
        v-if="exportTask.status === 'failed'"
        class="ml-auto shrink-0 rounded-lg bg-rose-500 px-3 py-1 text-xs text-white font-bold hover:bg-rose-600"
        @click="exportTask = null"
      >
        关闭
      </button>
    </div>

    <!-- ==================== 错误提示 ==================== -->
    <div
      v-if="error || workloadError"
      class="flex items-center gap-3 border border-rose-200 rounded-2xl bg-rose-50 px-5 py-3 dark:border-rose-800 dark:bg-rose-950/30"
    >
      <AlertTriangle :size="18" class="shrink-0 text-rose-500" />
      <span class="text-sm text-rose-600 font-bold dark:text-rose-400">{{ error || workloadError }}</span>
      <button
        class="ml-auto shrink-0 rounded-lg bg-rose-500 px-3 py-1 text-xs text-white font-bold hover:bg-rose-600"
        @click="fetchData"
      >
        重试
      </button>
    </div>

    <!-- ==================== 标题栏 ==================== -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-center gap-3">
        <div
          class="rounded-2xl from-sky-500 to-blue-600 bg-gradient-to-br p-2.5 text-white shadow-lg shadow-sky-500/25"
        >
          <BarChart3 :size="22" />
        </div>
        <div>
          <h1 class="text-xl text-slate-800 font-extrabold tracking-tight dark:text-slate-100">维保公司使用统计</h1>
          <p class="text-xs text-slate-500 font-medium">
            统计区间：{{ displayStart }} ~ {{ displayEnd }} |
            <template v-if="activeTab === 'workload'">共 {{ workloadSummary.staffCount }} 名维保人员</template>
            <template v-else>共 {{ usageSummary.totalCompanies }} 家维保公司</template>
          </p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button
          class="flex items-center gap-1.5 border border-slate-200 rounded-xl bg-white px-4 py-2 text-xs text-slate-500 font-bold shadow-sm transition-all dark:border-slate-800 dark:bg-slate-900 hover:bg-slate-50 dark:text-slate-400"
          :disabled="loading"
          @click="handleReset"
        >
          <RefreshCw :size="14" />
          重置
        </button>
        <button
          class="flex items-center gap-1.5 rounded-xl from-sky-500 to-blue-600 bg-gradient-to-r px-5 py-2 text-xs text-white font-bold shadow-lg shadow-sky-500/20 transition-all hover:from-sky-600 hover:to-blue-700 disabled:opacity-50"
          :disabled="loading || exportBusy"
          @click="handleExport"
        >
          <Loader2 v-if="exportBusy" :size="14" class="animate-spin" />
          <Download v-else :size="14" />
          {{
            exportTask?.status === 'processing'
              ? `生成中 ${exportTask.pdfCount}/${exportTask.pdfTotal}`
              : exporting
                ? '导出中...'
                : '导出报表'
          }}
        </button>
      </div>
    </div>

    <!-- ==================== 筛选区域 ==================== -->
    <div
      class="flex flex-col gap-4 border border-slate-200 rounded-[2rem] bg-white p-5 shadow-sm backdrop-blur-md md:flex-row md:items-end dark:border-slate-800 dark:bg-slate-900/40"
    >
      <div class="flex flex-col gap-1.5">
        <label class="text-slate-400 font-black tracking-[0.15em] uppercase text-[10px]">开始日期</label>
        <div class="relative">
          <Calendar class="absolute left-3 top-1/2 text-slate-400 -translate-y-1/2" :size="16" />
          <input
            v-model="startDate"
            type="date"
            class="min-w-[150px] w-full border border-slate-200 rounded-xl bg-slate-50 py-2 pl-10 pr-3 text-sm text-slate-700 font-medium transition-all dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <label class="text-slate-400 font-black tracking-[0.15em] uppercase text-[10px]">结束日期</label>
        <div class="relative">
          <Calendar class="absolute left-3 top-1/2 text-slate-400 -translate-y-1/2" :size="16" />
          <input
            v-model="endDate"
            type="date"
            class="min-w-[150px] w-full border border-slate-200 rounded-xl bg-slate-50 py-2 pl-10 pr-3 text-sm text-slate-700 font-medium transition-all dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>
      </div>
      <div class="flex flex-col gap-1.5">
        <label class="text-slate-400 font-black tracking-[0.15em] uppercase text-[10px]">维保公司</label>
        <CustomSelect
          v-model="companyFilter"
          :options="companyOptions"
          :icon="Building2"
          icon-class="text-sky-500"
          placeholder="全部维保公司"
          width="220px"
        />
      </div>
      <div class="flex flex-col flex-1 gap-1.5">
        <label class="text-slate-400 font-black tracking-[0.15em] uppercase text-[10px]">搜索</label>
        <div class="relative">
          <Search class="absolute left-3 top-1/2 text-slate-400 -translate-y-1/2" :size="16" />
          <input
            v-model="searchKeyword"
            type="text"
            :placeholder="activeTab === 'workload' ? '搜索姓名或手机号...' : '搜索公司名称...'"
            class="w-full border border-slate-200 rounded-xl bg-slate-50 py-2 pl-10 pr-3 text-sm text-slate-700 font-medium transition-all dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            @keyup.enter="handleSearch"
          />
        </div>
      </div>
      <button
        class="flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2 text-xs text-white font-bold shadow-lg shadow-sky-500/20 transition-all hover:bg-sky-600 disabled:opacity-50"
        :disabled="loading"
        @click="handleSearch"
      >
        <Search :size="14" />
        查询
      </button>
    </div>

    <!-- ==================== 汇总卡片 ==================== -->
    <div v-if="activeTab === 'usage'" class="grid grid-cols-2 gap-3 lg:grid-cols-6 md:grid-cols-3">
      <div class="stat-card">
        <div class="stat-icon bg-sky-500/10 text-sky-500">
          <Building2 :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">在保电梯</span>
          <span class="stat-value">{{ usageSummary.totalElevators.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-amber-500/10 text-amber-500">
          <AlertTriangle :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">预警电梯</span>
          <span class="stat-value">{{ usageSummary.totalHazard.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-rose-500/10 text-rose-500">
          <Wrench :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">急修电梯</span>
          <span class="stat-value">{{ usageSummary.totalRepair.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-emerald-500/10 text-emerald-500">
          <CheckCircle2 :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">已维保电梯</span>
          <span class="stat-value">{{ usageSummary.totalMaintainDone.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-orange-500/10 text-orange-500">
          <Clock :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">逾期签到</span>
          <span class="stat-value">{{ usageSummary.totalMaintainOverdue.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-violet-500/10 text-violet-500">
          <TrendingUp :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">维保公司</span>
          <span class="stat-value">{{ usageSummary.totalCompanies }}</span>
        </div>
      </div>
    </div>

    <div v-else-if="activeTab === 'maintain'" class="grid grid-cols-2 gap-3 lg:grid-cols-6 md:grid-cols-3">
      <div class="stat-card">
        <div class="stat-icon bg-sky-500/10 text-sky-500">
          <Building2 :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">在保电梯</span>
          <span class="stat-value">{{ maintainSummary.totalElevators.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-blue-500/10 text-blue-500">
          <BarChart3 :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">维保次数</span>
          <span class="stat-value">{{ maintainSummary.totalBills.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-emerald-500/10 text-emerald-500">
          <CheckCircle2 :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">已完成</span>
          <span class="stat-value">{{ maintainSummary.totalDone.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-amber-500/10 text-amber-500">
          <Clock :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">进行中</span>
          <span class="stat-value">{{ maintainSummary.totalDoing.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-rose-500/10 text-rose-500">
          <AlertTriangle :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">逾期签到</span>
          <span class="stat-value">{{ maintainSummary.totalOverdue.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-violet-500/10 text-violet-500">
          <TrendingUp :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">平均完成率</span>
          <span class="stat-value">{{ maintainSummary.avgCompletionRate }}%</span>
        </div>
      </div>
    </div>

    <div v-else class="grid grid-cols-2 gap-3 lg:grid-cols-6 md:grid-cols-3">
      <div class="stat-card">
        <div class="stat-icon bg-sky-500/10 text-sky-500">
          <Users :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">维保人员</span>
          <span class="stat-value">{{ workloadSummary.staffCount }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-blue-500/10 text-blue-500">
          <BarChart3 :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">任务总数</span>
          <span class="stat-value">{{ workloadSummary.totalTasks.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-emerald-500/10 text-emerald-500">
          <CheckCircle2 :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">已完成</span>
          <span class="stat-value">{{ workloadSummary.totalCompleted.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-amber-500/10 text-amber-500">
          <Clock :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">进行中</span>
          <span class="stat-value">{{ workloadSummary.totalInProgress.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-rose-500/10 text-rose-500">
          <AlertTriangle :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">逾期签到</span>
          <span class="stat-value">{{ workloadSummary.totalOverdue.toLocaleString() }}</span>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon bg-violet-500/10 text-violet-500">
          <Timer :size="18" />
        </div>
        <div class="stat-body">
          <span class="stat-label">平均作业时长</span>
          <span class="stat-value stat-value-sm">{{ formatDuration(workloadSummary.avgDuration) }}</span>
        </div>
      </div>
    </div>

    <!-- ==================== Tab 切换 + 表格 ==================== -->
    <div
      class="glass-panel overflow-hidden border border-slate-200 rounded-[2rem] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900/50"
    >
      <!-- Tab 栏 -->
      <div class="flex border-b border-slate-100 dark:border-slate-800">
        <button
          class="tab-btn"
          :class="{ 'tab-active': activeTab === 'usage' }"
          @click="
            activeTab = 'usage';
            currentPage = 1;
          "
        >
          <Building2 :size="15" />
          电梯档案统计
          <span
            class="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-slate-500 font-bold text-[10px] dark:bg-slate-800 dark:text-slate-400"
          >
            {{ usageTotal }}
          </span>
        </button>
        <button
          class="tab-btn"
          :class="{ 'tab-active': activeTab === 'maintain' }"
          @click="
            activeTab = 'maintain';
            currentPage = 1;
          "
        >
          <Wrench :size="15" />
          维保次数统计
          <span
            class="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-slate-500 font-bold text-[10px] dark:bg-slate-800 dark:text-slate-400"
          >
            {{ maintainTotal }}
          </span>
        </button>
        <button
          class="tab-btn"
          :class="{ 'tab-active': activeTab === 'workload' }"
          @click="
            activeTab = 'workload';
            currentPage = 1;
          "
        >
          <Users :size="15" />
          人员工作量
          <Loader2 v-if="workloadLoading" :size="12" class="animate-spin" />
          <span
            v-else
            class="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-slate-500 font-bold text-[10px] dark:bg-slate-800 dark:text-slate-400"
          >
            {{ workloadTotal }}
          </span>
        </button>
      </div>

      <!-- Tab 1: 电梯档案统计 -->
      <div v-if="activeTab === 'usage'" class="custom-scrollbar overflow-x-auto">
        <table class="w-full border-collapse text-left">
          <thead>
            <tr
              class="border-b border-slate-100 bg-slate-50/80 text-slate-400 font-black tracking-[0.2em] uppercase text-[10px] dark:border-slate-800 dark:bg-slate-900/80"
            >
              <th class="px-5 py-4">公司名称</th>
              <th class="px-5 py-4 text-center">总电梯数</th>
              <th class="px-5 py-4 text-center">有预警</th>
              <th class="px-5 py-4 text-center">有急修</th>
              <th class="px-5 py-4 text-center">预警+急修</th>
              <th class="px-5 py-4 text-center">已反馈</th>
              <th class="px-5 py-4 text-center">急修已处理</th>
              <th class="px-5 py-4 text-center">隐患反馈</th>
              <th class="px-5 py-4 text-center">已处理+隐患</th>
              <th class="px-5 py-4 text-center">维保计划次数</th>
              <th class="px-5 py-4 text-center">已维保</th>
              <th class="px-5 py-4 text-center">待维保</th>
              <th class="px-5 py-4 text-center">进行中</th>
              <th class="px-5 py-4 text-center">逾期签到</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-50 dark:divide-slate-800/40">
            <tr
              v-for="item in paginatedUsageList"
              :key="item.company_id"
              class="group transition-all hover:bg-sky-500/5"
            >
              <td class="px-5 py-4">
                <span
                  class="text-sm text-slate-700 font-bold transition-colors dark:text-slate-200 group-hover:text-sky-600"
                >
                  {{ item.company_name }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span class="text-sm text-slate-600 font-bold dark:text-slate-300">{{ item.elevator_total }}</span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.pushed_hazard_elev)
                      ? 'bg-amber-500/10 text-amber-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.pushed_hazard_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.repair_elev)
                      ? 'bg-rose-500/10 text-rose-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.repair_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.both_hazard_repair)
                      ? 'bg-orange-500/10 text-orange-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.both_hazard_repair }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.fault_feedback_elev)
                      ? 'bg-blue-500/10 text-blue-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.fault_feedback_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.repair_handled_elev)
                      ? 'bg-emerald-500/10 text-emerald-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.repair_handled_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.hazard_feedback_elev)
                      ? 'bg-violet-500/10 text-violet-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.hazard_feedback_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.handled_and_hazard_fb)
                      ? 'bg-indigo-500/10 text-indigo-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.handled_and_hazard_fb }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.maintain_elev)
                      ? 'bg-sky-500/10 text-sky-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.maintain_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.maintain_done_elev)
                      ? 'bg-emerald-500/10 text-emerald-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.maintain_done_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.maintain_pending_elev)
                      ? 'bg-amber-500/10 text-amber-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.maintain_pending_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.maintain_doing_elev)
                      ? 'bg-blue-500/10 text-blue-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.maintain_doing_elev }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    isAbnormal(item.maintain_overdue_elev)
                      ? 'bg-rose-500/10 text-rose-600 font-extrabold'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.maintain_overdue_elev }}
                </span>
              </td>
            </tr>
            <tr v-if="paginatedUsageList.length === 0">
              <td colspan="14" class="px-5 py-16 text-center text-sm text-slate-400">
                <Building2 :size="36" class="mx-auto mb-2 opacity-40" />
                暂无匹配的维保公司数据
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Tab 2: 维保次数统计 -->
      <div v-else-if="activeTab === 'maintain'" class="custom-scrollbar overflow-x-auto">
        <table class="w-full border-collapse text-left">
          <thead>
            <tr
              class="border-b border-slate-100 bg-slate-50/80 text-slate-400 font-black tracking-[0.2em] uppercase text-[10px] dark:border-slate-800 dark:bg-slate-900/80"
            >
              <th class="px-5 py-4">公司名称</th>

              <th class="px-5 py-4 text-center">总电梯数</th>
              <th class="px-5 py-4 text-center">维保电梯数</th>
              <th class="px-5 py-4 text-center">维保计划次数</th>
              <th class="px-5 py-4 text-center">已完成</th>
              <th class="px-5 py-4 text-center">待维保</th>
              <th class="px-5 py-4 text-center">进行中</th>
              <th class="px-5 py-4 text-center">逾期签到</th>
              <th class="px-5 py-4 text-center">其他</th>

              <th class="px-5 py-4 text-center">完成率</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-50 dark:divide-slate-800/40">
            <tr
              v-for="item in paginatedMaintainList"
              :key="item.company_id"
              class="group transition-all hover:bg-sky-500/5"
            >
              <td class="px-5 py-4">
                <span
                  class="text-sm text-slate-700 font-bold transition-colors dark:text-slate-200 group-hover:text-sky-600"
                >
                  {{ item.company_name }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span class="text-sm text-slate-600 font-bold dark:text-slate-300">{{ item.elevator_total }}</span>
              </td>
              <td class="px-5 py-4 text-center">
                <span class="text-sm text-slate-600 font-bold dark:text-slate-300">{{ item.elevator_cnt }}</span>
              </td>
              <td class="px-5 py-4 text-center">
                <span class="text-sm text-slate-600 font-bold dark:text-slate-300">{{ item.bill_cnt }}</span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    item.done_cnt > 0
                      ? 'bg-emerald-500/10 text-emerald-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.done_cnt }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    item.pending_cnt > 0
                      ? 'bg-amber-500/10 text-amber-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.pending_cnt }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    item.doing_cnt > 0
                      ? 'bg-blue-500/10 text-blue-600'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.doing_cnt }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span
                  class="badge-num"
                  :class="[
                    item.overdue_cnt > 0
                      ? 'bg-rose-500/10 text-rose-600 font-extrabold'
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  ]"
                >
                  {{ item.overdue_cnt }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <span class="text-sm text-slate-400">{{ item.other_cnt }}</span>
              </td>

              <td class="px-5 py-4 text-center">
                <div class="flex items-center justify-center gap-2">
                  <div class="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      class="h-full rounded-full transition-all"
                      :class="{
                        'bg-emerald-500': item.completion_rate >= 90,
                        'bg-amber-500': item.completion_rate >= 60 && item.completion_rate < 90,
                        'bg-rose-500': item.completion_rate > 0 && item.completion_rate < 60,
                        'bg-slate-200 dark:bg-slate-700': item.completion_rate === 0
                      }"
                      :style="{ width: `${Math.min(item.completion_rate, 100)}%` }"
                    />
                  </div>
                  <span class="text-xs font-extrabold" :class="[getRateColor(item.completion_rate)]">
                    {{ formatRate(item.completion_rate) }}
                  </span>
                </div>
              </td>
            </tr>
            <tr v-if="paginatedMaintainList.length === 0">
              <td colspan="10" class="px-5 py-16 text-center text-sm text-slate-400">
                <Wrench :size="36" class="mx-auto mb-2 opacity-40" />
                暂无匹配的维保公司数据
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Tab 3: 人员工作量 -->
      <div v-else>
        <p class="px-5 pt-4 text-xs text-slate-400 leading-relaxed">
          指定主负责人时台次记给主负责人，只指定副负责人时记给副负责人，都未指定时按接单人统计，无接单人不计入。按已完成台次倒序，最多
          200 人。
        </p>
        <div class="custom-scrollbar overflow-x-auto">
          <table class="w-full border-collapse text-left">
            <thead>
              <tr
                class="border-b border-slate-100 bg-slate-50/80 text-slate-400 font-black tracking-[0.2em] uppercase text-[10px] dark:border-slate-800 dark:bg-slate-900/80"
              >
                <th class="px-5 py-4">姓名</th>
                <th class="px-5 py-4">手机号</th>
                <th class="px-5 py-4 text-center">任务总数</th>
                <th class="px-5 py-4 text-center">已完成</th>
                <th class="px-5 py-4 text-center">进行中</th>
                <th class="px-5 py-4 text-center">逾期签到</th>
                <th class="px-5 py-4 text-center">完成率</th>
                <th class="px-5 py-4 text-center">平均作业时长</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-50 dark:divide-slate-800/40">
              <tr
                v-for="item in paginatedWorkloadList"
                :key="item.user_id"
                class="group transition-all hover:bg-sky-500/5"
              >
                <td class="px-5 py-4">
                  <span
                    class="text-sm text-slate-700 font-bold transition-colors dark:text-slate-200 group-hover:text-sky-600"
                  >
                    {{ item.realname || '—' }}
                  </span>
                </td>
                <td class="px-5 py-4">
                  <span class="text-sm text-slate-500 font-medium dark:text-slate-400">{{ item.phone || '—' }}</span>
                </td>
                <td class="px-5 py-4 text-center">
                  <span class="text-sm text-slate-600 font-bold dark:text-slate-300">{{ item.total }}</span>
                </td>
                <td class="px-5 py-4 text-center">
                  <span
                    class="badge-num"
                    :class="[
                      item.completed > 0
                        ? 'bg-emerald-500/10 text-emerald-600'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                    ]"
                  >
                    {{ item.completed }}
                  </span>
                </td>
                <td class="px-5 py-4 text-center">
                  <span
                    class="badge-num"
                    :class="[
                      item.in_progress > 0
                        ? 'bg-blue-500/10 text-blue-600'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                    ]"
                  >
                    {{ item.in_progress }}
                  </span>
                </td>
                <td class="px-5 py-4 text-center">
                  <span
                    class="badge-num"
                    :class="[
                      item.overdue > 0
                        ? 'bg-rose-500/10 text-rose-600 font-extrabold'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                    ]"
                  >
                    {{ item.overdue }}
                  </span>
                </td>
                <td class="px-5 py-4 text-center">
                  <div class="flex items-center justify-center gap-2">
                    <div class="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        class="h-full rounded-full transition-all"
                        :class="{
                          'bg-emerald-500': item.completion_rate >= 90,
                          'bg-amber-500': item.completion_rate >= 60 && item.completion_rate < 90,
                          'bg-rose-500': item.completion_rate > 0 && item.completion_rate < 60,
                          'bg-slate-200 dark:bg-slate-700': item.completion_rate === 0
                        }"
                        :style="{ width: `${Math.min(item.completion_rate, 100)}%` }"
                      />
                    </div>
                    <span class="text-xs font-extrabold" :class="[getRateColor(item.completion_rate)]">
                      {{ formatRate(item.completion_rate) }}
                    </span>
                  </div>
                </td>
                <td class="px-5 py-4 text-center">
                  <span class="text-sm text-slate-600 font-bold dark:text-slate-300">
                    {{ item.completed > 0 ? formatDuration(item.avg_duration_minutes) : '—' }}
                  </span>
                </td>
              </tr>
              <tr v-if="paginatedWorkloadList.length === 0">
                <td colspan="8" class="px-5 py-16 text-center text-sm text-slate-400">
                  <Users :size="36" class="mx-auto mb-2 opacity-40" />
                  {{ workloadLoading ? '人员工作量加载中...' : '暂无匹配的维保人员数据' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 底部分页栏 -->
      <footer class="flex items-center justify-between border-t border-slate-100 px-5 py-3 dark:border-slate-800">
        <span class="flex items-center gap-2 text-slate-400 font-bold text-[10px]">
          <div class="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
          共
          <span class="text-sky-500">{{ activeTotal }}</span>
          条记录
        </span>
        <div class="flex items-center gap-1">
          <button
            class="rounded-lg p-2 text-slate-400 transition-all hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
            :disabled="currentPage <= 1"
            @click="handlePageChange(currentPage - 1)"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <button
            v-for="p in totalPages"
            :key="p"
            class="rounded-lg px-3 py-1.5 text-xs font-bold transition-all"
            :class="[
              p === currentPage
                ? 'bg-sky-500 text-white shadow-sm'
                : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            ]"
            @click="handlePageChange(p)"
          >
            {{ p }}
          </button>
          <button
            class="rounded-lg p-2 text-slate-400 transition-all hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
            :disabled="currentPage >= totalPages || totalPages === 0"
            @click="handlePageChange(currentPage + 1)"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
/* ===== 汇总卡片 ===== */
.stat-card {
  display: flex;
  align-items: center;
  gap: 12px;
  border-radius: 1.25rem;
  border: 1px solid rgba(148, 163, 184, 0.18);
  background: rgba(255, 255, 255, 0.9);
  padding: 14px 16px;
  backdrop-filter: blur(8px);
  transition: all 0.2s;
}
:is(.dark .stat-card) {
  border-color: rgba(71, 85, 105, 0.3);
  background: rgba(15, 23, 42, 0.7);
}
.stat-card:hover {
  border-color: rgba(14, 165, 233, 0.35);
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.08);
}
.stat-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 14px;
  flex-shrink: 0;
}
.stat-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.stat-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #94a3b8;
}
.stat-value {
  font-size: 20px;
  font-weight: 900;
  color: #1e293b;
  letter-spacing: -0.02em;
}
.stat-value-sm {
  font-size: 16px;
}
:is(.dark .stat-value) {
  color: #e2e8f0;
}

/* ===== Tab 按钮 ===== */
.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 12px 20px;
  font-size: 13px;
  font-weight: 700;
  color: #94a3b8;
  border-bottom: 2px solid transparent;
  background: none;
  cursor: pointer;
  transition: all 0.2s;
}
:is(.dark .tab-btn) {
  color: #64748b;
}
.tab-btn:hover {
  color: #0ea5e9;
  background: rgba(14, 165, 233, 0.04);
}
.tab-active {
  color: #0ea5e9;
  border-bottom-color: #0ea5e9;
}

/* ===== 数值徽章 ===== */
.badge-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  padding: 2px 8px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* ===== 自定义滚动条 ===== */
.custom-scrollbar::-webkit-scrollbar {
  height: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  border-radius: 3px;
  background: rgba(148, 163, 184, 0.3);
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: rgba(148, 163, 184, 0.5);
}

/* ===== 动画 ===== */
.animate-in {
  animation: fadeIn 0.4s ease-out;
}
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* ===== 深色模式适配 ===== */
:is(.dark .glass-panel) {
  border-color: rgba(51, 65, 85, 0.6);
}
</style>
