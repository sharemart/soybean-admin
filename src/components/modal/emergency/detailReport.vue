<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NImage } from 'naive-ui';
import { Activity, Camera, FileText, History, MapPin, Phone, Siren, User, X } from 'lucide-vue-next';
import { fetchUrgentTaskInfo } from '@/service/api/repair/repairApi';
import type { UrgentTaskAttachment, UrgentTaskInfo, UrgentTaskInfoParams } from '@/service/api/repair/repair';
import { getImageUrl } from '@/hooks/common/getImageUrl';

const props = withDefaults(
  defineProps<{
    isOpen: boolean;
    taskId?: string | number | null;
    repairId?: number | null;
    task?: { id?: string | number } | null;
  }>(),
  {
    taskId: null,
    repairId: null,
    task: null
  }
);

const emit = defineEmits(['close', 'update']);

const detail = ref<UrgentTaskInfo | null>(null);
const loading = ref(false);
const errorText = ref('');
let requestSerial = 0;

const showText = (value?: string | number | null) => {
  if (value === null || value === undefined || value === '') return '—';
  return String(value);
};

const splitSlash = (value?: string | number | null) => {
  if (value === null || value === undefined || value === '') return [];
  return String(value)
    .split('/')
    .map(item => item.trim())
    .filter(Boolean);
};

const buildParams = (): UrgentTaskInfoParams | null => {
  const repairId = Number(props.repairId);
  if (repairId > 0) return { repair_id: repairId };

  const taskId = props.taskId ?? props.task?.id;
  if (taskId !== null && taskId !== undefined && String(taskId).trim()) {
    return { task_id: String(taskId).trim() };
  }
  return null;
};

const loadDetail = async () => {
  const params = buildParams();
  const serial = ++requestSerial;
  detail.value = null;
  errorText.value = '';
  if (!params) {
    errorText.value = '缺少急修单号，无法查询详情';
    return;
  }

  loading.value = true;
  try {
    const res = await fetchUrgentTaskInfo(params);
    if (serial !== requestSerial) return;
    if (res.data?.code === 2000 && res.data.data) {
      detail.value = res.data.data;
    } else {
      errorText.value = res.data?.message || res.data?.msg || '急修单详情加载失败';
    }
  } catch (error) {
    console.error(error);
    if (serial === requestSerial) errorText.value = '急修单详情加载失败';
  } finally {
    if (serial === requestSerial) loading.value = false;
  }
};

watch(
  () => [props.isOpen, props.taskId, props.repairId, props.task?.id] as const,
  ([open]) => {
    if (!open) {
      detail.value = null;
      errorText.value = '';
      loading.value = false;
      return;
    }
    loadDetail();
  }
);

const trapped = computed(() => detail.value?.is_tiring === 1);

const statusClass = computed(() => {
  const type = detail.value?.repair_type;
  if (type === 1 || trapped.value) return 'bg-rose-500/10 text-rose-500';
  if (type === 4 || type === 6) return 'bg-emerald-500/10 text-emerald-600';
  if (type === 5) return 'bg-slate-100 text-slate-400';
  if (type === 3) return 'bg-sky-500/10 text-sky-600';
  if (type === 2) return 'bg-indigo-500/10 text-indigo-500';
  return 'bg-amber-500/10 text-amber-600';
});

const coordinateText = computed(() => {
  const longitude = detail.value?.longitude;
  const latitude = detail.value?.latitude;
  if (!longitude && !latitude) return '—';
  return `${longitude || '—'}, ${latitude || '—'}`;
});

const maintainers = computed(() => {
  const names = splitSlash(detail.value?.maintainer_name);
  const phones = splitSlash(detail.value?.maintainer_phone);
  const ids = splitSlash(detail.value?.maintainer_user_id);
  const count = Math.max(names.length, phones.length, ids.length);
  return Array.from({ length: count }, (_, index) => ({
    id: ids[index] || '',
    name: names[index] || '—',
    phone: phones[index] || ''
  }));
});

const clockinImages = computed(() => {
  const list = (detail.value?.clockin_imgs || []).filter(Boolean);
  if (list.length) return list;
  return detail.value?.clockin_img ? [detail.value.clockin_img] : [];
});

const signatures = computed(() =>
  [
    { label: '安全员签字', path: detail.value?.signature_img_one },
    { label: '维保员签字', path: detail.value?.signature_img_two },
    { label: '物业签字', path: detail.value?.signature_img_three }
  ].filter(item => item.path)
);

const logDotClass = (type: number) => {
  const map: Record<number, string> = {
    1: 'bg-rose-500',
    2: 'bg-amber-500',
    3: 'bg-indigo-500',
    4: 'bg-sky-500',
    5: 'bg-emerald-500',
    6: 'bg-slate-400',
    7: 'bg-slate-500'
  };
  return map[type] || 'bg-slate-300';
};

const isImageFile = (file: UrgentTaskAttachment) => file.file_type === 3;
const isVideoFile = (file: UrgentTaskAttachment) => file.file_type === 1;
const isAudioFile = (file: UrgentTaskAttachment) => file.file_type === 2;

const handleClose = () => emit('close');
</script>

<template>
  <div v-if="isOpen" class="fixed inset-0 z-[1600] flex items-center justify-center p-4">
    <div
      class="animate-in fade-in absolute inset-0 bg-slate-950/85 backdrop-blur-md duration-300"
      @click="handleClose"
    ></div>

    <div
      class="animate-in zoom-in-95 relative h-[90vh] max-w-5xl w-full flex flex-col overflow-hidden border border-white/10 rounded-[3rem] bg-white text-left font-sans shadow-2xl duration-500 dark:bg-slate-900"
    >
      <div
        class="flex items-center justify-between border-b border-slate-100 p-8 dark:border-slate-800"
        :class="[trapped ? 'bg-rose-500/5' : 'bg-slate-50/50']"
      >
        <div class="flex items-center gap-5">
          <div
            class="rounded-[1.5rem] p-4 shadow-lg"
            :class="[trapped ? 'bg-rose-500 text-white animate-pulse' : 'bg-sky-500 text-white']"
          >
            <Siren :size="32" />
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-3">
              <h3 class="text-2xl font-black tracking-tight">
                {{ detail?.task_id || taskId || task?.id || '急修详情' }}
              </h3>
              <span
                v-if="detail"
                class="rounded-full px-3 py-1 text-[10px] font-black tracking-widest"
                :class="statusClass"
              >
                {{ detail.repair_type_text || '处理中' }}
              </span>
              <span
                v-if="trapped"
                class="rounded-full bg-rose-500 px-3 py-1 text-[10px] text-white font-black tracking-widest"
              >
                困人
              </span>
            </div>
            <p class="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-bold">
              <Activity :size="14" class="text-sky-500" />
              <span>{{ detail?.fault_source_text || '急修单' }}</span>
              <span v-if="detail?.source_system">· {{ detail.source_system }}</span>
              <span v-if="detail?.fault_type">· {{ detail.fault_type }}</span>
            </p>
          </div>
        </div>
        <button
          class="rounded-full p-3 text-slate-400 transition-all hover:bg-slate-200 dark:hover:bg-slate-800"
          @click="handleClose"
        >
          <X :size="28" />
        </button>
      </div>

      <div v-if="loading" class="flex flex-1 items-center justify-center text-sm text-slate-400 font-bold">
        急修单详情加载中...
      </div>

      <div v-else-if="errorText" class="flex flex-1 flex-col items-center justify-center gap-4">
        <p class="text-sm text-rose-500 font-bold">{{ errorText }}</p>
        <button
          class="rounded-2xl bg-slate-100 px-6 py-2 text-[11px] text-slate-500 font-black"
          @click="loadDetail"
        >
          重新加载
        </button>
      </div>

      <div v-else-if="detail" class="flex flex-1 overflow-hidden">
        <div
          class="custom-scrollbar flex-1 overflow-y-auto border-r border-slate-100 p-8 space-y-8 dark:border-slate-800"
        >
          <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section class="space-y-3">
              <h4 class="flex items-center gap-2 text-[10px] text-slate-400 font-black tracking-[0.2em] uppercase">
                <MapPin :size="14" class="text-sky-500" />
                报修地点与设备
              </h4>
              <div
                class="grid grid-cols-2 gap-3 border border-slate-100 rounded-3xl bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">电梯名称</p>
                  <p class="text-sm text-slate-800 font-black dark:text-white">{{ showText(detail.elevator_name) }}</p>
                </div>
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">电梯编号</p>
                  <p class="text-sm font-bold">{{ showText(detail.elevator_number) }}</p>
                </div>

                <div>
                  <p class="text-[10px] text-slate-400 font-bold">所属小区</p>
                  <p class="text-sm font-bold">{{ showText(detail.village_name) }}</p>
                </div>
                <div class="col-span-2">
                  <p class="text-[10px] text-slate-400 font-bold">电梯地址</p>
                  <p class="text-sm font-bold">{{ showText(detail.address) }}</p>
                </div>
                <div class="col-span-2">
                  <p class="text-[10px] text-slate-400 font-bold">经纬度</p>
                  <p class="text-sm font-mono font-bold">{{ coordinateText }}</p>
                </div>
              </div>
            </section>

            <section class="space-y-3">
              <h4 class="flex items-center gap-2 text-[10px] text-slate-400 font-black tracking-[0.2em] uppercase">
                <User :size="14" class="text-indigo-500" />
                维保与报修
              </h4>
              <div
                class="border border-slate-100 rounded-3xl bg-slate-50 p-5 space-y-3 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <p class="text-[10px] text-slate-400 font-bold">维保单位</p>
                    <p class="text-sm font-bold">{{ showText(detail.company_name) }}</p>
                  </div>
                  <div>
                    <p class="text-[10px] text-slate-400 font-bold">维保小组</p>
                    <p class="text-sm font-bold">{{ showText(detail.group_name) }}</p>
                  </div>
                  <div class="col-span-2">
                    <p class="text-[10px] text-slate-400 font-bold">报修人</p>
                    <p class="text-sm font-bold">{{ showText(detail.fault_user_name) }}</p>
                  </div>
                </div>
                <div v-if="maintainers.length" class="space-y-2">
                  <p class="text-[10px] text-slate-400 font-bold">维保人员</p>
                  <div v-for="person in maintainers" :key="`${person.id}-${person.name}`" class="flex items-center justify-between gap-3">
                    <p class="text-sm font-black">{{ person.name }}</p>
                    <a
                      v-if="person.phone"
                      class="flex items-center gap-1 text-xs text-sky-500 font-bold font-mono"
                      :href="`tel:${person.phone}`"
                    >
                      <Phone :size="12" />
                      {{ person.phone }}
                    </a>
                  </div>
                </div>
                <p v-else class="text-sm text-slate-400 font-bold">暂未指定维保人员</p>
              </div>
            </section>
          </div>

          <section class="space-y-3">
            <h4 class="flex items-center gap-2 text-[10px] text-slate-400 font-black tracking-[0.2em] uppercase">
              <FileText :size="14" class="text-amber-500" />
              故障信息
            </h4>
            <div class="border border-amber-500/10 rounded-[2rem] bg-amber-500/5 p-6 space-y-4">
              <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">故障名称</p>
                  <p class="text-sm font-black">{{ showText(detail.fault_name) }}</p>
                </div>
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">显示代码</p>
                  <p class="text-sm font-mono font-black">{{ showText(detail.fault_display_code) }}</p>
                </div>
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">故障编码</p>
                  <p class="text-sm font-mono font-bold">{{ showText(detail.fault_code) }}</p>
                </div>
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">发生楼层</p>
                  <p class="text-sm font-bold">{{ showText(detail.repair_floor) }}</p>
                </div>
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">故障属性</p>
                  <p class="text-sm font-bold">{{ showText(detail.fault_attr_text) }}</p>
                </div>
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">安全级别</p>
                  <p class="text-sm font-bold">{{ showText(detail.security_level_text) }}</p>
                </div>
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">是否困人</p>
                  <p class="text-sm font-bold" :class="trapped ? 'text-rose-500' : ''">
                    {{ showText(detail.is_tiring_text) }}
                  </p>
                </div>
                <div>
                  <p class="text-[10px] text-slate-400 font-bold">急修建议</p>
                  <p class="text-sm font-bold">{{ showText(detail.suggest_text) }}</p>
                </div>
              </div>
              <div>
                <p class="text-[10px] text-slate-400 font-bold">故障内容</p>
                <p class="mt-1 text-sm text-slate-600 font-medium leading-relaxed dark:text-slate-300">
                  {{ showText(detail.fault_content) }}
                </p>
              </div>
              <div v-if="detail.fault_solve">
                <p class="text-[10px] text-slate-400 font-bold">处理建议</p>
                <p class="mt-1 text-sm text-slate-600 font-medium leading-relaxed dark:text-slate-300">
                  {{ detail.fault_solve }}
                </p>
              </div>
            </div>
          </section>

          <section class="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div class="rounded-2xl bg-slate-50 p-4 dark:bg-slate-950/40">
              <p class="text-[10px] text-slate-400 font-bold">故障开始</p>
              <p class="mt-1 text-xs font-mono font-bold">{{ showText(detail.fault_time) }}</p>
            </div>
            <div class="rounded-2xl bg-slate-50 p-4 dark:bg-slate-950/40">
              <p class="text-[10px] text-slate-400 font-bold">接单时间</p>
              <p class="mt-1 text-xs font-mono font-bold">{{ showText(detail.repair_time) }}</p>
            </div>
            <div class="rounded-2xl bg-slate-50 p-4 dark:bg-slate-950/40">
              <p class="text-[10px] text-slate-400 font-bold">到达现场</p>
              <p class="mt-1 text-xs font-mono font-bold">{{ showText(detail.arrival_time) }}</p>
            </div>
            <div class="rounded-2xl bg-slate-50 p-4 dark:bg-slate-950/40">
              <p class="text-[10px] text-slate-400 font-bold">故障结束</p>
              <p class="mt-1 text-xs font-mono font-bold">{{ showText(detail.fault_end_time) }}</p>
            </div>
          </section>

          <section class="space-y-3">
            <h4 class="text-[10px] text-slate-400 font-black tracking-[0.2em] uppercase">处置结果</h4>
            <div class="grid grid-cols-2 gap-4 md:grid-cols-3">
              <div>
                <p class="text-[10px] text-slate-400 font-bold">审核状态</p>
                <p class="text-sm font-bold">{{ showText(detail.is_audit_text) }}</p>
              </div>
              <div>
                <p class="text-[10px] text-slate-400 font-bold">是否更换零件</p>
                <p class="text-sm font-bold">{{ showText(detail.is_replace_text) }}</p>
              </div>
              <div>
                <p class="text-[10px] text-slate-400 font-bold">是否签字</p>
                <p class="text-sm font-bold">{{ detail.is_signature === 1 ? '已签字' : '未签字' }}</p>
              </div>
            </div>
            <div class="border border-emerald-500/10 rounded-[2rem] bg-emerald-500/5 p-5">
              <p class="text-[10px] text-slate-400 font-bold">故障处理内容</p>
              <p class="mt-1 text-sm text-emerald-700 font-medium leading-relaxed">{{ showText(detail.content) }}</p>
            </div>
          </section>

          <section v-if="clockinImages.length" class="space-y-3">
            <h4 class="flex items-center gap-2 text-[10px] text-slate-400 font-black tracking-[0.2em] uppercase">
              <Camera :size="14" class="text-emerald-500" />
              现场打卡照片
            </h4>
            <div class="grid grid-cols-3 gap-4">
              <NImage
                v-for="(img, index) in clockinImages"
                :key="`${img}-${index}`"
                :src="getImageUrl(img)"
                object-fit="cover"
                class="aspect-video overflow-hidden border border-slate-200 rounded-2xl bg-slate-100"
              />
            </div>
          </section>

          <section v-if="signatures.length" class="space-y-3">
            <h4 class="text-[10px] text-slate-400 font-black tracking-[0.2em] uppercase">签字</h4>
            <div class="grid grid-cols-3 gap-4">
              <div v-for="item in signatures" :key="item.label" class="space-y-2">
                <p class="text-[10px] text-slate-400 font-bold">{{ item.label }}</p>
                <NImage
                  :src="getImageUrl(item.path)"
                  object-fit="contain"
                  class="h-24 w-full border border-slate-200 rounded-2xl bg-white"
                />
              </div>
            </div>
          </section>

          <section v-if="detail.attachments?.length" class="space-y-3">
            <h4 class="text-[10px] text-slate-400 font-black tracking-[0.2em] uppercase">急修附件</h4>
            <div class="grid grid-cols-2 gap-4 md:grid-cols-3">
              <div
                v-for="file in detail.attachments"
                :key="file.id"
                class="overflow-hidden border border-slate-200 rounded-2xl bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40"
              >
                <NImage
                  v-if="isImageFile(file)"
                  :src="getImageUrl(file.file_url)"
                  object-fit="cover"
                  class="aspect-video w-full"
                />
                <video
                  v-else-if="isVideoFile(file)"
                  :src="getImageUrl(file.file_url)"
                  controls
                  class="aspect-video w-full bg-black"
                />
                <audio v-else-if="isAudioFile(file)" :src="getImageUrl(file.file_url)" controls class="w-full p-3" />
                <a
                  v-else
                  class="block px-4 py-6 text-sm text-sky-500 font-bold"
                  :href="getImageUrl(file.file_url)"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {{ file.file_name || '查看文件' }}
                </a>
                <p class="px-3 py-2 text-[10px] text-slate-400 font-bold">
                  {{ file.file_name || file.file_type_text }}
                </p>
              </div>
            </div>
          </section>
        </div>

        <div class="custom-scrollbar w-80 flex flex-col overflow-y-auto bg-slate-50/30 p-8 dark:bg-slate-950/20">
          <h4 class="mb-6 flex items-center gap-2 text-[10px] text-slate-400 font-black tracking-[0.2em] uppercase">
            <History :size="14" class="text-sky-500" />
            处理过程
          </h4>
          <ol v-if="detail.logs?.length" class="space-y-5">
            <li v-for="(log, index) in detail.logs" :key="`${log.time}-${log.type}-${index}`" class="flex gap-3">
              <div class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" :class="logDotClass(log.type)"></div>
              <div>
                <p class="text-sm font-black">{{ log.type_text || '处理记录' }}</p>
                <p class="mt-1 text-[11px] text-slate-400 font-mono">{{ log.time || '—' }}</p>
              </div>
            </li>
          </ol>
          <p v-else class="text-sm text-slate-400">暂无处理过程</p>
        </div>
      </div>

      <div
        class="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 p-8 dark:border-slate-800 dark:bg-slate-950/30"
      >
        <span class="text-[10px] text-slate-400 font-bold">
          急修单 ID：{{ detail?.repair_id || '—' }}
        </span>
        <button
          class="rounded-2xl bg-slate-100 px-10 py-3.5 text-[11px] text-slate-500 font-black tracking-widest dark:bg-slate-800 hover:bg-slate-200"
          @click="handleClose"
        >
          关闭
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.custom-scrollbar {
  scrollbar-width: thin;
}
.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  @apply bg-slate-300 dark:bg-slate-700 rounded-full;
}
</style>
