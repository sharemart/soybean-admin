<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NTag, useMessage } from 'naive-ui';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  ChevronRight,
  Cpu,
  Database,
  DoorClosed,
  DoorOpen,
  Download,
  Gauge,
  History,
  MapPin,
  Power,
  QrCode,
  Radio,
  ShieldCheck,
  Users,
  Video,
  Wifi,
  X,
  Zap
} from 'lucide-vue-next';
import { exportElevatorMaintainRecordsZip, fetchElevatorDetail } from '@/service/api/component/component';
import { getNoticeQrcode } from '@/service/api/dashboard/dashboard';
import { fetchElevatorRunRecord } from '@/service/api/elevator/elevator';
import { useLiftMqttSync } from '@/utils/useLiftMqttSync';
import FaultWidget from '@/components/modal/monitoring/FaultWidget.vue';
import MaintenanceWidget from '@/components/modal/monitoring/MaintenanceWidget.vue';
import StatsWidget from '@/components/modal/monitoring/StatsWidget.vue';
import InfoWidget from '@/components/modal/monitoring/InfoWidget.vue';
import WarningWidget from '@/components/modal/monitoring/WarningWidget.vue';
import ElevatorShaftSimulation from '@/components/elevator/ElevatorShaftSimulation.vue';

const router = useRouter();
const routeId = useRoute().query.id as string;
const id = ref(routeId);
const message = useMessage();

const navigateTo = (path: string) => router.push(path);

const elevatorInfo = ref<any>({});
const totalFloor = ref(10);
const runRecord = ref<{
  r_times: number;
  o_times: number;
  delta_r_times: number;
  source: string;
  snapshot_time: number;
} | null>(null);

const runInfo = ref<Record<string, any>>({});
const liftInfo = ref({
  system: 3,
  elevatorNumber: '',
  registerCode: '',
  wit_device_key: ''
});

// ===================== MQTT 连接 =====================
const { connect, disconnect } = useLiftMqttSync({
  liftInfo,
  runInfo
});

const getBaseState = () => ({
  floor: runInfo.value.floor ?? 1,
  mqttFloor: runInfo.value.mqttFloor ?? 1,
  targetFloor: runInfo.value.targetFloor ?? 1,
  levelingFloor: runInfo.value.levelingFloor ?? 0,
  directionArrow: runInfo.value.directionArrow ?? 0,
  direction: runInfo.value.direction ?? 'idle',
  doorStatus: runInfo.value.doorStatus ?? 'closed',
  speed: runInfo.value.speed ?? 0,
  status: runInfo.value.status ?? 'stop',
  distance: runInfo.value.distance ?? 0,
  hasFault: runInfo.value.hasFault ?? false,
  errorCode: runInfo.value.errorCode ?? 0,
  load: runInfo.value.load ?? 0,
  hasPeople: runInfo.value.hasPeople ?? false,
  safetyCircuit: runInfo.value.safetyCircuit ?? true,
  powerStatus: runInfo.value.powerStatus ?? true,
  isLeveling: runInfo.value.isLeveling ?? true,
  alarmButton: runInfo.value.alarmButton ?? false
});

const getRunStats = () => ({
  totalRunCount: runInfo.value.runCount ?? 0,
  totalRunTime: runInfo.value.runTime ?? 0,
  totalMileage: (runInfo.value.distance ?? 0) / 1000,
  todayRunCount: 0,
  totalDoorCount: 0,
  avgResponseTime: 0
});

const liveData = computed(() => ({
  ...getBaseState(),
  ...getRunStats()
}));

// ========== ✅ 时间格式化工具 ==========
const formatSeconds = (seconds: number) => {
  if (!seconds) return '00:00:00';
  const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
};

// ===================== 状态计算 =====================
const liveFloor = computed(() => liveData.value.floor);
const direction = computed(() => {
  const d = liveData.value.direction;
  return d === 'up' || d === 'down' ? d : 'idle';
});
const doorStatus = computed(() => liveData.value.doorStatus);
const speed = computed(() => liveData.value.speed);
const load = computed(() => liveData.value.load);

const hasPeople = computed(() => liveData.value.hasPeople);
const safetyCircuit = computed(() => liveData.value.safetyCircuit);
const powerStatus = computed(() => liveData.value.powerStatus);
const isLeveling = computed(() => liveData.value.isLeveling);
const alarmButton = computed(() => liveData.value.alarmButton);

// ===================== 地下楼层计算（适配系统4） =====================
const undergroundFloorCount = computed(() => {
  // 系统4的 floormin 为 1，说明没有地下楼层
  if (runInfo.value.floormin && runInfo.value.floormin > 0) {
    return 0;
  }
  // 默认2层地下
  return 2;
});

const systemLabel = computed(() => {
  const labelMap: Record<number, string> = {
    1: '玖玖系统',
    2: '非玖玖系统',
    3: '浅水系统',
    4: '维特系统'
  };
  return labelMap[liftInfo.value.system] || '浅水系统';
});

const controlModes = ref([
  { label: 'autoMode', text: '自动模式', active: false },
  { label: 'overload', text: '超载锁定', active: false },
  { label: 'lockLadder', text: '锁梯状态', active: false },
  { label: 'fire', text: '消防返回', active: false },
  { label: 'driver', text: '司机模式', active: false },
  { label: 'overhaul', text: '检修模式', active: false },
  { label: 'fault', text: '故障告警', active: false },
  { label: 'earthquake', text: '地震应急', active: false },
  { label: 'prohibited', text: '违禁物识别', active: false },
  { label: 'emergencyPower', text: '应急电源', active: false }
]);

watch(
  runInfo,
  () => {
    controlModes.value.forEach(item => {
      if (item.label === 'fault') {
        item.active = Boolean(runInfo.value.hasFault);
      } else {
        item.active = Boolean(runInfo.value[item.label]);
      }
    });
  },
  { deep: true }
);

watch(
  runInfo,
  val => {
    console.log('val', val);

    // 同步 totalFloor（系统4的 floormax）
    if (val.floormax) {
      totalFloor.value = val.floormax;
    }
  },
  { deep: true }
);

// ===================== 弹窗 =====================
const isWidgetModalOpen = ref(false);
const currentWidgetId = ref<string | null>(null);

const widgetItems = ref([
  { id: 'fault', label: '故障记录', icon: AlertCircle, color: 'text-rose-500' },
  { id: 'maintenance', label: '维保记录', icon: History, color: 'text-sky-500' },
  { id: 'stats', label: '运行统计', icon: BarChart3, color: 'text-indigo-500' },
  { id: 'info', label: '综合信息', icon: Database, color: 'text-emerald-500' },
  { id: 'warning', label: '预警记录', icon: Radio, color: 'text-amber-500' }
]);

const widgetTitles = computed(() => ({
  fault: '历史故障记录',
  maintenance: '维保任务日志',
  stats: '运行统计深度分析',
  info: '设备综合履历与实时工况',
  warning: '核心系统预警记录'
}));

const openWidgetModal = (widgetId: string) => {
  currentWidgetId.value = widgetId;
  isWidgetModalOpen.value = true;
};

const closeWidgetModal = () => {
  isWidgetModalOpen.value = false;
  currentWidgetId.value = null;
};

const exportDialogOpen = ref(false);
const exportLoading = ref(false);
const exportYear = ref(new Date().getFullYear());
const yearOptions = computed(() => {
  const currentYear = new Date().getFullYear();
  return Array.from({ length: 8 }, (_, index) => currentYear - 5 + index);
});

const openExportMaintainRecordsDialog = () => {
  exportYear.value = new Date().getFullYear();
  exportDialogOpen.value = true;
};

const getDownloadUrl = (fileUrl: string) => {
  const BASE_URL = import.meta.env.VITE_SERVICE_BASE_URL || '';
  const baseUrl = BASE_URL.endsWith('/') ? BASE_URL.slice(0, -1) : BASE_URL;

  return fileUrl.startsWith('http') ? fileUrl : baseUrl + fileUrl;
};

const confirmExportMaintainRecords = async () => {
  const elevatorId = Number(id.value);

  if (!elevatorId) {
    message.error('缺少电梯ID，无法导出维保记录');
    return;
  }

  try {
    exportLoading.value = true;
    const res = await exportElevatorMaintainRecordsZip({
      elevator_id: elevatorId,
      year: exportYear.value
    });

    if (res?.data?.code === 2000) {
      const fileUrl = res.data.data?.file_url;
      if (!fileUrl) {
        message.error('导出成功，但未返回下载地址');
        return;
      }

      const link = document.createElement('a');
      link.href = getDownloadUrl(fileUrl);
      link.download = `维保记录_${elevatorInfo.value.elevator_name || elevatorId}_${exportYear.value}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      message.success('维保记录压缩包导出成功');
      exportDialogOpen.value = false;
    } else {
      message.error(res?.data?.msg || res?.data?.message || '维保记录压缩包导出失败');
    }
  } catch {
    message.error('导出异常，请稍后重试');
  } finally {
    exportLoading.value = false;
  }
};

const handleShareQrcode = async () => {
  const elevatorId = Number(id.value);
  if (!elevatorId) {
    message.error('缺少电梯ID，无法获取二维码');
    return;
  }

  try {
    const res = await getNoticeQrcode({ elevator_id: elevatorId });

    if (res?.data?.code === 2000) {
      const { qrcode_url, notice_url } = res.data.data || {};
      const rawUrl = qrcode_url || notice_url;

      if (!rawUrl) {
        message.error('获取二维码成功，但未返回图片地址');
        return;
      }

      qrCodeRawUrl.value = rawUrl;
      qrCodeUrl.value = getDownloadUrl(rawUrl);
      qrCodeDialogVisible.value = true;
    } else {
      message.error(res?.data?.message || '获取二维码失败');
    }
  } catch {
    message.error('获取二维码异常，请稍后重试');
  }
};

const qrCodeDialogVisible = ref(false);
const qrCodeUrl = ref('');
const qrCodeRawUrl = ref('');
const qrDownloadLoading = ref(false);

const downloadQrCode = async () => {
  const rawUrl = qrCodeRawUrl.value;
  if (!rawUrl) {
    message.error('二维码地址为空，无法下载');
    return;
  }

  qrDownloadLoading.value = true;

  try {
    const response = await fetch(rawUrl);
    if (!response.ok) {
      message.error('下载失败，请稍后重试');
      return;
    }
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = qrCodeRawUrl.value.split('/').pop()?.split('?')[0] || 'qrcode.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  } catch {
    message.error('下载失败，请稍后重试');
  } finally {
    qrDownloadLoading.value = false;
  }
};

// ===================== 生命周期 =====================
onMounted(async () => {
  try {
    const res = await fetchElevatorDetail({ elevator_id: Number(id.value) });
    if (res?.data?.code === 2000) {
      elevatorInfo.value = res.data.data || {};
      totalFloor.value =
        elevatorInfo.value.total_floor && elevatorInfo.value.total_floor > 0 ? elevatorInfo.value.total_floor : 10;
      liftInfo.value.system = elevatorInfo.value.system ?? 3;
      liftInfo.value.elevatorNumber = elevatorInfo.value.elevator_number ?? '';
      liftInfo.value.registerCode = elevatorInfo.value.register_code ?? '';
      liftInfo.value.wit_device_key = elevatorInfo.value.wit_device_key ?? '';
      connect();
    }
    const recordRes = await fetchElevatorRunRecord({ elevator_id: Number(id.value) });
    if (recordRes?.data?.code === 2000) {
      runRecord.value = recordRes.data.data;
    }
  } catch (err) {
    console.error('获取电梯详情失败', err);
  }
});

onUnmounted(() => {
  disconnect();
});
</script>

<template>
  <div class="animate-in slide-in-from-right h-full flex flex-col duration-500 space-y-6">
    <div
      class="flex flex-col items-start justify-between gap-4 border border-slate-200 rounded-[2.5rem] bg-white p-5 shadow-sm backdrop-blur-md lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900/40"
    >
      <div class="flex items-center gap-4">
        <button
          class="rounded-2xl bg-slate-100 p-3 transition-all dark:bg-slate-800 hover:bg-sky-500 hover:text-white"
          @click="navigateTo('/monitoring/demo')"
        >
          <ArrowLeft :size="20" />
        </button>
        <div class="text-left">
          <div class="mb-1 flex items-center gap-3">
            <h2 class="text-xl font-black tracking-tight">{{ elevatorInfo.elevator_name }}</h2>
            <NTag type="success" size="small" round class="font-black tracking-widest uppercase text-[10px]">
              实时在线
            </NTag>
          </div>
          <div class="flex items-center gap-4 text-xs text-slate-500 font-medium">
            <span class="flex items-center gap-1">
              <ShieldCheck :size="14" class="text-sky-500" />
              注册码: {{ elevatorInfo.register_code || '暂无数据' }}
            </span>
            <span class="flex items-center gap-1">
              <Wifi :size="14" class="text-indigo-500" />
              终端ID: {{ elevatorInfo.factory_code || '暂无数据' }}
            </span>
            <span class="flex items-center gap-1">
              <Zap :size="14" class="text-emerald-500" />
              电梯编号: {{ elevatorInfo.elevator_number || '暂无数据' }}
            </span>
            <span class="flex items-center gap-1">
              <MapPin :size="14" class="text-amber-500" />
              总楼层: {{ totalFloor }} 层
            </span>
            <span class="flex items-center gap-1">
              <Cpu :size="14" class="text-rose-500" />
              {{ systemLabel }}
            </span>
          </div>
        </div>
      </div>
      <div class="w-full flex items-center gap-3 lg:w-auto">
        <button
          class="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-sky-500 px-5 py-2.5 text-white font-black tracking-widest uppercase shadow-lg shadow-sky-500/20 transition-all text-[10px] lg:flex-none hover:bg-sky-600"
        >
          <Zap :size="14" />
          呼梯控制
        </button>
        <button
          class="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-5 py-2.5 text-white font-black tracking-widest uppercase shadow-lg shadow-rose-500/20 transition-all text-[10px] lg:flex-none hover:bg-rose-600"
        >
          <Video :size="14" />
          5G 视频救援
        </button>
        <button
          class="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-2.5 text-white font-black tracking-widest uppercase shadow-emerald-500/20 shadow-lg transition-all text-[10px] lg:flex-none hover:bg-emerald-600"
          @click="openExportMaintainRecordsDialog"
        >
          <Download :size="14" />
          导出维保记录
        </button>
        <button
          class="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-2.5 text-white font-black tracking-widest uppercase shadow-amber-500/20 shadow-lg transition-all text-[10px] lg:flex-none hover:bg-amber-600"
          @click="handleShareQrcode"
        >
          <QrCode :size="14" />
          公示二维码
        </button>

        <!-- ★ 二维码弹窗 ★ -->
        <Teleport to="body">
          <div v-if="qrCodeDialogVisible" class="fixed inset-0 z-[20300] flex items-center justify-center p-4">
            <div
              class="animate-in fade-in absolute inset-0 bg-slate-950/80 backdrop-blur-md"
              @click="qrCodeDialogVisible = false"
            />

            <div
              class="animate-in zoom-in-95 relative max-w-md w-full flex flex-col overflow-hidden border border-white/10 rounded-[2.5rem] bg-white shadow-2xl dark:bg-slate-900"
            >
              <div
                class="flex items-center justify-between border-b border-amber-100 bg-amber-50/50 p-5 dark:border-amber-900/20 dark:bg-amber-950/20"
              >
                <div class="flex items-center gap-3">
                  <div class="rounded-2xl bg-amber-100 p-2.5 text-amber-500 dark:bg-amber-500/15">
                    <QrCode :size="20" />
                  </div>
                  <div>
                    <h3 class="text-lg font-black tracking-tight">公示二维码</h3>
                    <p class="mt-0.5 text-slate-400 font-bold tracking-widest uppercase text-[10px]">
                      Elevator Notice QR
                    </p>
                  </div>
                </div>
                <button
                  class="rounded-full p-2 text-slate-400 transition-all hover:bg-amber-100 hover:text-amber-500 dark:hover:bg-amber-500/10"
                  @click="qrCodeDialogVisible = false"
                >
                  <X :size="20" />
                </button>
              </div>

              <div class="flex flex-col items-center gap-6 p-8">
                <div
                  class="border border-slate-100 rounded-2xl bg-white p-4 shadow-inner dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <img v-if="qrCodeUrl" :src="qrCodeUrl" alt="公示二维码" class="h-64 w-64 object-contain" />
                  <div v-else class="h-64 w-64 flex items-center justify-center text-slate-300">
                    <div class="h-8 w-8 animate-spin border-2 border-amber-500 border-t-transparent rounded-full" />
                  </div>
                </div>

                <button
                  class="flex items-center gap-2 rounded-2xl bg-amber-500 px-8 py-3 text-xs text-white font-black tracking-widest uppercase shadow-amber-500/20 shadow-lg transition-all active:scale-95 hover:bg-amber-600 disabled:opacity-60"
                  :disabled="qrDownloadLoading"
                  @click="downloadQrCode"
                >
                  <div
                    v-if="qrDownloadLoading"
                    class="h-4 w-4 animate-spin border-2 border-white border-t-transparent rounded-full"
                  />
                  <Download v-else :size="16" />
                  {{ qrDownloadLoading ? '下载中...' : '下载二维码' }}
                </button>
              </div>
            </div>
          </div>
        </Teleport>
      </div>
    </div>

    <div class="grid grid-cols-1 min-h-0 flex-1 gap-6 lg:grid-cols-12">
      <ElevatorShaftSimulation
        class="lg:col-span-3"
        :current-floor="liveFloor"
        :direction="direction"
        :door-status="doorStatus"
        :speed="speed"
        :load="load"
        :total-floor="totalFloor"
        :underground-floor-count="undergroundFloorCount"
        :floors="elevatorInfo.floors"
        :system="liftInfo.system"
      />

      <div class="custom-scrollbar flex flex-col gap-6 overflow-y-auto text-left lg:col-span-9">
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-6 md:grid-cols-4">
          <!-- ===================== 门状态：开绿色 / 关灰色 ===================== -->
          <div
            class="flex flex-col items-center justify-center gap-2 border rounded-2xl p-4 transition-all"
            :class="
              doorStatus === 'open'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            "
          >
            <component :is="doorStatus === 'open' ? DoorOpen : DoorClosed" :size="20" />
            <div class="text-center">
              <p class="mb-0.5 uppercase opacity-60 text-[9px]">门状态</p>
              <p class="text-xs font-bold">{{ doorStatus === 'open' ? '已开启' : '已关闭' }}</p>
            </div>
          </div>

          <!-- ===================== 轿厢内（统一灰色） ===================== -->
          <div
            class="flex flex-col items-center justify-center gap-2 border border-slate-200 rounded-2xl bg-slate-50 p-4 text-slate-400 transition-all"
          >
            <Users :size="20" />
            <div class="text-center">
              <p class="mb-0.5 uppercase opacity-60 text-[9px]">轿厢内</p>
              <p class="text-xs font-bold">{{ hasPeople ? '有人' : '无人' }}</p>
            </div>
          </div>

          <!-- ===================== 安全回路 闭合=绿色 ===================== -->
          <div
            class="flex flex-col items-center justify-center gap-2 border rounded-2xl p-4 transition-all"
            :class="
              safetyCircuit
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            "
          >
            <ShieldCheck :size="20" />
            <div class="text-center">
              <p class="mb-0.5 uppercase opacity-60 text-[9px]">安全回路</p>
              <p class="text-xs font-bold">{{ safetyCircuit ? '闭合' : '断开' }}</p>
            </div>
          </div>

          <!-- ===================== 平层位置 精确=绿色 ===================== -->
          <div
            class="flex flex-col items-center justify-center gap-2 border rounded-2xl p-4 transition-all"
            :class="
              isLeveling
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            "
          >
            <MapPin :size="20" />
            <div class="text-center">
              <p class="mb-0.5 uppercase opacity-60 text-[9px]">平层位置</p>
              <p class="text-xs font-bold">{{ isLeveling ? '精确平层' : '非平层' }}</p>
            </div>
          </div>

          <!-- ===================== 主电源 正常=绿色 ===================== -->
          <div
            class="flex flex-col items-center justify-center gap-2 border rounded-2xl p-4 transition-all"
            :class="
              powerStatus
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            "
          >
            <Power :size="20" />
            <div class="text-center">
              <p class="mb-0.5 uppercase opacity-60 text-[9px]">主电源</p>
              <p class="text-xs font-bold">{{ powerStatus ? '正常供电' : '供电中断' }}</p>
            </div>
          </div>

          <!-- ===================== 报警按钮 无触发=绿色 ===================== -->
          <div
            class="flex flex-col items-center justify-center gap-2 border rounded-2xl p-4 transition-all"
            :class="
              !alarmButton
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-rose-500/20 bg-rose-500/10 text-rose-600'
            "
          >
            <AlertCircle :size="20" />
            <div class="text-center">
              <p class="mb-0.5 uppercase opacity-60 text-[9px]">报警按钮</p>
              <p class="text-xs font-bold">{{ alarmButton ? '已触发' : '无触发' }}</p>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div
            class="glass-panel relative overflow-hidden border border-slate-200 rounded-[2.5rem] bg-slate-50 p-8 dark:border-slate-800 dark:bg-slate-900"
          >
            <div class="absolute right-0 top-0 p-8 opacity-5"><Activity :size="100" /></div>
            <div class="mb-5 flex items-center gap-2">
              <Gauge :size="20" class="text-sky-500" />
              <h3 class="text-sm font-bold">数字化运行概况</h3>
            </div>
            <div class="space-y-1">
              <div class="flex justify-between border-b py-2">
                <span class="text-slate-400 uppercase text-[10px]">累计运行次数</span>
                <span class="text-xs font-mono">{{ (runRecord?.r_times ?? 0).toLocaleString('zh-CN') }} 次</span>
              </div>
              <div v-if="liveData.totalRunTime" class="flex justify-between border-b py-2">
                <span class="text-slate-400 uppercase text-[10px]">累计运行时间</span>
                <span class="text-xs font-mono">{{ formatSeconds(liveData.totalRunTime) }}</span>
              </div>
              <div v-if="liveData.totalMileage" class="flex justify-between border-b py-2">
                <span class="text-slate-400 uppercase text-[10px]">总运行里程</span>
                <span class="text-xs font-mono">{{ liveData.totalMileage.toFixed(2) }} km</span>
              </div>
              <div class="flex justify-between border-b py-2">
                <span class="text-slate-400 uppercase text-[10px]">累计开门次数</span>
                <span class="text-xs font-mono">{{ (runRecord?.o_times ?? 0).toLocaleString('zh-CN') }} 次</span>
              </div>
              <div class="flex justify-between border-b py-2">
                <span class="text-slate-400 uppercase text-[10px]">运行增量</span>
                <span class="text-xs font-mono">{{ (runRecord?.delta_r_times ?? 0).toLocaleString('zh-CN') }} 次</span>
              </div>
              <div class="flex justify-between border-b py-2">
                <span class="text-slate-400 uppercase text-[10px]">今日运行次数</span>
                <span class="text-xs font-mono">{{ liveData.todayRunCount }} 次</span>
              </div>
              <div class="flex justify-between py-2">
                <span class="text-slate-400 uppercase text-[10px]">平均响应耗时</span>
                <span class="text-xs font-mono">{{ liveData.avgResponseTime }} s</span>
              </div>
            </div>
          </div>

          <div class="glass-panel border border-slate-200 rounded-[2.5rem] p-8 dark:border-slate-800">
            <div class="mb-5 flex items-center gap-2">
              <Radio :size="20" class="text-indigo-500" />
              <h3 class="text-sm font-bold">控制逻辑标志位</h3>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div
                v-for="(item, i) in controlModes"
                :key="i"
                class="flex items-center gap-3 border rounded-2xl p-3 transition-all"
                :class="
                  item.active
                    ? 'bg-sky-500 text-white border-sky-600 shadow-lg'
                    : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 text-slate-400'
                "
              >
                <div
                  class="h-2 w-2 rounded-full"
                  :class="item.active ? 'bg-white animate-pulse' : 'bg-slate-300'"
                ></div>
                <span class="font-black tracking-widest uppercase text-[10px]">{{ item.text }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-4 pb-10 lg:grid-cols-5 md:grid-cols-3">
          <button
            v-for="item in widgetItems"
            :key="item.id"
            class="group flex flex-col items-center justify-center border border-slate-100 rounded-[2rem] bg-white p-6 shadow-sm transition-all active:scale-95 dark:border-slate-800 hover:border-sky-500"
            @click="openWidgetModal(item.id)"
          >
            <component
              :is="item.icon"
              :size="24"
              class="mb-3 text-slate-400 transition-colors group-hover:[&_*]:text-sky-500"
            />
            <span
              class="text-slate-600 font-black tracking-[0.1em] uppercase text-[11px] dark:text-slate-400 group-hover:text-slate-900"
            >
              {{ item.label }}
            </span>
            <ChevronRight
              :size="14"
              class="mt-2 text-slate-300 transition-all group-hover:translate-x-1 group-hover:text-sky-500"
            />
          </button>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="isWidgetModalOpen" class="fixed inset-0 z-[20000] flex items-center justify-center p-4">
        <div
          class="animate-in fade-in absolute inset-0 bg-slate-950/80 backdrop-blur-md duration-300"
          @click.passive="closeWidgetModal"
        ></div>

        <div
          class="animate-in zoom-in-95 relative max-w-[1200px] w-full flex flex-col overflow-hidden border border-white/10 rounded-[3rem] bg-white font-sans shadow-2xl duration-500 dark:bg-slate-900"
        >
          <div
            class="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 p-6 dark:border-slate-800 dark:bg-slate-950/30"
          >
            <div class="flex items-center gap-4">
              <div class="rounded-2xl bg-sky-500 p-3 text-white shadow-lg">
                <component :is="widgetItems.find(i => i.id === currentWidgetId)?.icon" size="24" />
              </div>
              <div>
                <h3 class="text-xl font-black tracking-tight">
                  {{ widgetTitles[currentWidgetId!] }}
                </h3>
                <p class="mt-1 text-slate-500 font-bold tracking-[0.2em] uppercase text-[10px]">
                  Elevator Monitoring Widget
                </p>
              </div>
            </div>
            <button
              class="rounded-full p-2 transition-all hover:bg-slate-200 dark:hover:bg-slate-800"
              @click="closeWidgetModal"
            >
              <X :size="24" />
            </button>
          </div>

          <div class="custom-scrollbar flex-1 overflow-y-auto p-8">
            <FaultWidget v-if="currentWidgetId === 'fault'" key="fault" :elevator_id="Number(id)" />
            <MaintenanceWidget
              v-else-if="currentWidgetId === 'maintenance'"
              key="maintenance"
              :elevator_id="Number(id)"
            />
            <StatsWidget v-else-if="currentWidgetId === 'stats'" key="stats" />
            <InfoWidget
              v-else-if="currentWidgetId === 'info'"
              key="info"
              :speed="speed"
              :elevator-name="elevatorInfo.elevator_name"
              :total-floor="totalFloor"
              :design-speed="elevatorInfo.max_speed"
              :is-online="!liveData.hasFault"
            />
            <WarningWidget v-else-if="currentWidgetId === 'warning'" key="warning" :elevator-id="Number(id)" />
            <div v-else class="py-10 text-center text-slate-400">
              <p>模块开发中</p>
            </div>
          </div>

          <div
            class="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 p-6 dark:border-slate-800 dark:bg-slate-950/30"
          >
            <span class="text-slate-400 font-black tracking-[0.3em] uppercase text-[9px]">Elevator Pulse Widget</span>
            <div class="flex gap-4">
              <button
                class="rounded-2xl bg-slate-100 px-8 py-3 text-slate-500 font-black tracking-widest uppercase transition-all text-[11px] dark:bg-slate-800 hover:bg-slate-200"
                @click="closeWidgetModal"
              >
                取消退出
              </button>
              <button
                class="rounded-2xl bg-sky-500 px-10 py-3 text-white font-black tracking-widest uppercase shadow-sky-500/20 shadow-xl transition-all text-[11px] active:scale-95 hover:bg-sky-600"
                @click="closeWidgetModal"
              >
                确认关闭
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <NModal
      v-model:show="exportDialogOpen"
      class="export-maintain-records-modal"
      preset="dialog"
      title="导出维保记录压缩包"
    >
      <div class="py-4">
        <div class="mb-4 rounded-2xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-800/60">
          <div class="mb-1 text-slate-700 font-bold dark:text-slate-200">
            {{ elevatorInfo.elevator_name || '当前电梯' }}
          </div>
          <div>电梯ID：{{ id }}</div>
          <div v-if="elevatorInfo.elevator_number">电梯编码：{{ elevatorInfo.elevator_number }}</div>
        </div>

        <label class="mb-2 block text-xs text-slate-500 font-bold">选择年份</label>
        <select
          v-model.number="exportYear"
          class="w-full border border-slate-200 rounded-xl bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition-colors dark:border-slate-700 focus:border-sky-500 dark:bg-slate-900 dark:text-slate-200"
        >
          <option v-for="item in yearOptions" :key="item" :value="item">{{ item }}年</option>
        </select>
      </div>
      <template #action>
        <button
          class="border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold dark:border-slate-700"
          :disabled="exportLoading"
          @click="exportDialogOpen = false"
        >
          取消
        </button>
        <button
          class="rounded-xl bg-sky-500 px-6 py-2 text-xs text-white font-bold disabled:opacity-50"
          :disabled="exportLoading"
          @click="confirmExportMaintainRecords"
        >
          {{ exportLoading ? '导出中...' : '确认导出' }}
        </button>
      </template>
    </NModal>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
  height: 4px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: rgba(148, 163, 184, 0.5);
  border-radius: 2px;
}
.animate-in {
  animation-duration: 0.5s;
  animation-fill-mode: both;
}
.slide-in-from-right {
  animation-name: slideInFromRight;
}
.zoom-in-95 {
  animation-name: zoomIn95;
}
.animate-bounce {
  animation: bounce 1s infinite;
}
.animate-pulse {
  animation: pulse 2s infinite;
}
@keyframes slideInFromRight {
  from {
    transform: translateX(20px);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
@keyframes zoomIn95 {
  from {
    transform: scale(0.95);
    opacity: 0;
  }
  to {
    transform: scale(1);
    opacity: 1;
  }
}
@keyframes bounce {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-5px);
  }
}
@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

:global(.export-maintain-records-modal) {
  width: 420px;
}
</style>
