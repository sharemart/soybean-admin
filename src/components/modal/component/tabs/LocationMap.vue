<script setup lang="ts">
import { nextTick, onUnmounted, reactive, ref, watch } from 'vue';
import { NButton, NInput, NSelect, useMessage } from 'naive-ui';
import { Map, RefreshCw, Search } from 'lucide-vue-next';
import { getVillageDetail } from '@/service/api/community/community';
import { useAreaSelector } from '@/utils/composables/useAreaSelector';

declare global {
  interface Window {
    AMap: any;
    _AMapSecurityConfig?: { securityJsCode: string };
  }
}

interface Props {
  formData: Record<string, any>;
}

const emit = defineEmits<{
  'update:formData': [value: Record<string, any>];
}>();

const props = withDefaults(defineProps<Props>(), {
  formData: () => ({})
});

const message = useMessage();

const localFormData = reactive({
  province: null,
  provinceName: '',
  city: null,
  cityName: '',
  district: null,
  districtName: '',
  address: '',
  latitude: '',
  longitude: '',
  address_ss: ''
});

const {
  provinceOptions,
  cityOptions,
  districtOptions,
  loading: areaLoading,
  fetchProvinceList,
  fetchCityList,
  fetchDistrictList
} = useAreaSelector(localFormData);

const mapContainer = ref<HTMLDivElement | null>(null);
let map: any = null;
let marker: any = null;
let geocoder: any = null;

const loading = reactive({
  ...areaLoading,
  addressResolve: false,
  mapLoading: false
});

const isSyncingParent = ref(false);
const lockAutoJump = ref(false);
const mapInited = ref(false); // 地图是否已初始化

const convertLatLngToAddressSs = () => {
  const { latitude, longitude } = localFormData;
  localFormData.address_ss = latitude && longitude ? `${latitude},${longitude}` : '';
};

const updateMapPosition = (lat: number, lng: number) => {
  if (!map || !marker || !window.AMap) return;
  try {
    const point = new window.AMap.LngLat(lng, lat);
    map.setCenter(point);
    marker.setPosition(point);
  } catch (err) {}
};

const geocodeAddress = (address: string): Promise<{ lat: number; lng: number } | null> =>
  new Promise(resolve => {
    if (!geocoder) return resolve(null);
    geocoder.getLocation(address, (status: string, result: any) => {
      const location = result?.geocodes?.[0]?.location;
      if (status === 'complete' && location) {
        resolve({ lat: location.getLat(), lng: location.getLng() });
      } else {
        resolve(null);
      }
    });
  });

const jumpToAddress = async (address: string) => {
  if (!geocoder || !address || lockAutoJump.value) return;
  try {
    const p = await geocodeAddress(address);
    if (p) updateMapPosition(p.lat, p.lng);
  } catch {}
};

// 【修复】安全加载地图脚本
const loadAMapScript = () => {
  return new Promise<void>((resolve, reject) => {
    if (window.AMap) return resolve();
    if (document.querySelector('script[src*="webapi.amap.com/maps"]')) {
      const check = setInterval(() => {
        if (window.AMap) {
          clearInterval(check);
          loading.mapLoading = false;
          resolve();
        }
      }, 100);
      return;
    }

    loading.mapLoading = true;
    window._AMapSecurityConfig = {
      securityJsCode: import.meta.env.VITE_AMAP_SECURITY_CODE
    };
    const script = document.createElement('script');
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${import.meta.env.VITE_AMAP_KEY}&plugin=AMap.Geocoder`;
    script.onload = () => {
      loading.mapLoading = false;
      setTimeout(resolve, 200);
    };
    script.onerror = () => {
      loading.mapLoading = false;
      reject();
    };
    document.body.appendChild(script);
  });
};

const initMap = async () => {
  if (mapInited.value || !mapContainer.value) return;
  await nextTick();

  const el = mapContainer.value;
  // 强制给容器正确尺寸
  el.style.width = '100%';
  el.style.height = '100%';
  el.style.minHeight = '300px';

  await new Promise(r => setTimeout(r, 100));

  const lat = Number(localFormData.latitude) || 39.908823;
  const lng = Number(localFormData.longitude) || 116.39747;

  // 【修复】创建前先销毁
  if (map) {
    map.destroy();
    map = null;
    marker = null;
  }

  map = new window.AMap.Map(el, {
    center: new window.AMap.LngLat(lng, lat),
    zoom: 16,
    viewMode: '2D'
  });

  marker = new window.AMap.Marker({
    map,
    position: new window.AMap.LngLat(lng, lat)
  });
  geocoder = new window.AMap.Geocoder();

  map.on('click', (evt: any) => {
    const pos = evt.lnglat;
    marker.setPosition(pos);
    localFormData.latitude = pos.getLat().toFixed(6);
    localFormData.longitude = pos.getLng().toFixed(6);
    convertLatLngToAddressSs();
    emit('update:formData', { ...localFormData });
  });

  mapInited.value = true;
};

const resolveAddress = async (address: string) => {
  if (!geocoder || !address) return;
  loading.addressResolve = true;
  try {
    const p = await geocodeAddress(address);
    if (p) {
      updateMapPosition(p.lat, p.lng);
      localFormData.latitude = p.lat.toFixed(6);
      localFormData.longitude = p.lng.toFixed(6);
      convertLatLngToAddressSs();
      emit('update:formData', { ...localFormData });
      message.success('定位成功');
    }
  } catch {
    message.error('解析失败');
  } finally {
    loading.addressResolve = false;
  }
};

const locateByAddress = () => {
  if (!localFormData.address) return message.warning('请输入地址');
  const full = [localFormData.provinceName, localFormData.cityName, localFormData.districtName, localFormData.address]
    .filter(Boolean)
    .join('');
  resolveAddress(full);
};

const resetForm = () => {
  Object.assign(localFormData, {
    province: null,
    provinceName: '',
    city: null,
    cityName: '',
    district: null,
    districtName: '',
    address: '',
    latitude: '',
    longitude: '',
    address_ss: ''
  });
  emit('update:formData', { ...localFormData });
  if (map) updateMapPosition(39.908823, 116.39747);
};

// 逆地址解析
const reverseGeocode = async (lat: number, lng: number) => {
  if (!window.AMap) return;
  const geocoder = new window.AMap.Geocoder();

  try {
    const regeocode = await new Promise<any>((resolve, reject) => {
      geocoder.getAddress([lng, lat], (status: string, result: any) => {
        if (status === 'complete' && result?.regeocode) {
          resolve(result.regeocode);
        } else {
          reject(new Error(status));
        }
      });
    });

    if (regeocode.addressComponent) {
      const { province, city, district } = regeocode.addressComponent;

      localFormData.provinceName = province;
      localFormData.cityName = city;
      localFormData.districtName = district;

      await fetchProvinceList();
      await nextTick();

      const pItem = provinceOptions.value.find(
        i => province.includes(i.label) || i.label.includes(province.replace('省', '').replace('市', ''))
      );
      if (!pItem) return;
      localFormData.province = pItem.value;

      await fetchCityList(pItem.value);
      await nextTick();

      const cItem = cityOptions.value.find(i => city.includes(i.label) || i.label.includes(city.replace('市', '')));
      if (!cItem) return;
      localFormData.city = cItem.value;

      await fetchDistrictList(cItem.value);
      await nextTick();

      const dItem = districtOptions.value.find(i => district.includes(i.label) || i.label.includes(district));
      if (dItem) localFormData.district = dItem.value;
    }
  } catch (e) {}
};

const normalizeId = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '' || value === 0) return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
};

const matchOption = (options: { label: string; value: number | string }[], id: number | null) => {
  if (!id) return undefined;
  return options.find(item => Number(item.value) === id);
};

/** 按省市区 ID 逐级请求下拉，并回填选中项 */
const fillAreaOptions = async (
  area: {
    province: number | null;
    city: number | null;
    district: number | null;
    provinceName: string;
    cityName: string;
    districtName: string;
    address: string;
  },
  current: () => boolean
) => {
  if (!current()) return false;
  if (area.address && !localFormData.address) {
    localFormData.address = area.address;
  }
  if (!area.province) return false;

  const provinceItem = matchOption(provinceOptions.value, area.province);
  localFormData.province = provinceItem?.value ?? area.province;
  localFormData.provinceName = provinceItem?.label || area.provinceName;

  await fetchCityList(area.province);
  if (!current() || !area.city) return current();

  const cityItem = matchOption(cityOptions.value, area.city);
  localFormData.city = cityItem?.value ?? area.city;
  localFormData.cityName = cityItem?.label || area.cityName;

  await fetchDistrictList(area.city);
  if (!current()) return false;
  if (area.district) {
    const districtItem = matchOption(districtOptions.value, area.district);
    localFormData.district = districtItem?.value ?? area.district;
    localFormData.districtName = districtItem?.label || area.districtName;
  }
  return true;
};

/** 小区详情里的省市区，作为电梯本身没有地区字段时的来源 */
const fetchVillageArea = async (villageId: number) => {
  try {
    const res = await getVillageDetail({ village_id: villageId });
    if (res?.data?.code !== 2000 || !res.data?.data) return null;
    const village = res.data.data;
    return {
      province: normalizeId(village.province),
      city: normalizeId(village.city),
      district: normalizeId(village.district),
      provinceName: village.province_name || '',
      cityName: village.city_name || '',
      districtName: village.district_name || '',
      address: village.address || '',
      latitude: village.latitude || '',
      longitude: village.longitude || ''
    };
  } catch {
    return null;
  }
};

let initSeq = 0;

const initFormFromProps = async (val: any) => {
  if (!val) return;
  const seq = ++initSeq;
  const current = () => seq === initSeq;
  isSyncingParent.value = true;
  lockAutoJump.value = true;

  const source = {
    province: val.province,
    city: val.city,
    district: val.district,
    provinceName: val.province_name || val.provinceName || '',
    cityName: val.city_name || val.cityName || '',
    districtName: val.district_name || val.districtName || '',
    address: val.address || '',
    latitude: val.latitude || '',
    longitude: val.longitude || '',
    address_ss: val.address_ss || '',
    village_id: val.village_id
  };

  Object.assign(localFormData, {
    province: null,
    city: null,
    district: null,
    provinceName: '',
    cityName: '',
    districtName: '',
    address: source.address,
    latitude: source.latitude,
    longitude: source.longitude,
    address_ss: source.address_ss
  });

  try {
    await fetchProvinceList();
    if (!current()) return;

    const fromForm = {
      province: normalizeId(source.province),
      city: normalizeId(source.city),
      district: normalizeId(source.district),
      provinceName: source.provinceName,
      cityName: source.cityName,
      districtName: source.districtName,
      address: source.address
    };

    const area = fromForm.province
      ? fromForm
      : source.village_id
        ? await fetchVillageArea(Number(source.village_id))
        : null;
    if (!current()) return;

    const filled = area ? await fillAreaOptions(area, current) : false;
    if (!current()) return;

    await loadAMapScript();
    if (!current()) return;
    await initMap();
    if (!current()) return;

    if (!filled && localFormData.latitude && localFormData.longitude) {
      await reverseGeocode(Number(localFormData.latitude), Number(localFormData.longitude));
    }
    if (!current()) return;
    if (localFormData.latitude && localFormData.longitude) {
      updateMapPosition(Number(localFormData.latitude), Number(localFormData.longitude));
    }
  } catch (err) {
  } finally {
    if (current()) {
      setTimeout(() => {
        if (!current()) return;
        lockAutoJump.value = false;
        isSyncingParent.value = false;
      }, 500);
    }
  }
};

// 省市区切换
const handleProvinceChange = async () => {
  lockAutoJump.value = false;
  localFormData.city = null;
  localFormData.district = null;
  await fetchCityList(localFormData.province);
  if (localFormData.provinceName) jumpToAddress(localFormData.provinceName);
};

const handleCityChange = async () => {
  localFormData.district = null;
  await fetchDistrictList(localFormData.city);
  if (localFormData.cityName) jumpToAddress(localFormData.cityName);
};

const handleDistrictChange = async () => {
  await nextTick();
  const addr = `${localFormData.provinceName}${localFormData.cityName}${localFormData.districtName}`;
  if (addr) jumpToAddress(addr);
};

watch(
  () => [props.formData?.elevator_id ?? '', props.formData?.village_id ?? ''].join('|'),
  async () => {
    await initFormFromProps(props.formData);
  },
  { immediate: true }
);

watch(
  () => [localFormData.latitude, localFormData.longitude],
  ([lat, lng]) => {
    convertLatLngToAddressSs();
    if (lat && lng && map) updateMapPosition(Number(lat), Number(lng));
  },
  { deep: true }
);

watch(
  () => localFormData.province,
  id => {
    if (!normalizeId(id)) {
      localFormData.provinceName = '';
      return;
    }
    const item = matchOption(provinceOptions.value, normalizeId(id));
    if (item) localFormData.provinceName = item.label;
  }
);
watch(
  () => localFormData.city,
  id => {
    if (!normalizeId(id)) {
      localFormData.cityName = '';
      return;
    }
    const item = matchOption(cityOptions.value, normalizeId(id));
    if (item) localFormData.cityName = item.label;
  }
);
watch(
  () => localFormData.district,
  id => {
    if (!normalizeId(id)) {
      localFormData.districtName = '';
      return;
    }
    const item = matchOption(districtOptions.value, normalizeId(id));
    if (item) localFormData.districtName = item.label;
  }
);

// 【修复】安全销毁
onUnmounted(() => {
  try {
    if (map) {
      map.destroy();
      map = null;
    }
  } catch {}
  mapInited.value = false;
});
</script>

<template>
  <div class="h-full w-full flex flex-col overflow-hidden border rounded-xl bg-white shadow-md">
    <div class="flex flex-shrink-0 flex-wrap items-center gap-3 border-b p-4">
      <div class="flex items-center gap-2">
        <Map class="text-slate-500" :size="18" />
        <span class="text-sm font-semibold">电梯定位</span>
      </div>

      <div class="flex flex-1 flex-wrap items-center gap-3">
        <NSelect
          v-model:value="localFormData.province"
          placeholder="省"
          :options="provinceOptions"
          :loading="areaLoading.provinceLoading"
          class="w-44"
          clearable
          @update:value="handleProvinceChange"
        />
        <NSelect
          v-model:value="localFormData.city"
          placeholder="市"
          :options="cityOptions"
          :loading="areaLoading.cityLoading"
          :disabled="!localFormData.province"
          class="w-44"
          clearable
          @update:value="handleCityChange"
        />
        <NSelect
          v-model:value="localFormData.district"
          placeholder="区/县"
          :options="districtOptions"
          :loading="areaLoading.districtLoading"
          :disabled="!localFormData.city"
          class="w-44"
          clearable
          @update:value="handleDistrictChange"
        />

        <NInput v-model:value="localFormData.address" placeholder="输入详细地址" class="flex-1" clearable />

        <NButton type="primary" :disabled="loading.addressResolve" @click="locateByAddress">
          <Search :size="16" class="mr-1" />
          搜索
        </NButton>
      </div>

      <div class="flex gap-2">
        <NButton ghost @click="resetForm">
          <RefreshCw :size="14" />
        </NButton>
      </div>
    </div>

    <div class="flex gap-5 border-b p-3 text-xs text-slate-500">
      <div>纬度：{{ localFormData.latitude || '未获取' }}</div>
      <div>经度：{{ localFormData.longitude || '未获取' }}</div>
    </div>

    <!-- 地图容器（修复后） -->
    <div class="relative h-full w-full flex-1">
      <div ref="mapContainer" class="tmap-container"></div>

      <div v-if="loading.mapLoading" class="absolute inset-0 flex items-center justify-center bg-white/80">
        地图加载中...
      </div>
      <div
        v-if="loading.addressResolve"
        class="absolute right-3 top-3 rounded bg-black/60 px-3 py-1 text-xs text-white"
      >
        定位中...
      </div>
    </div>
  </div>
</template>

<style>
.tmap-container {
  width: 100% !important;
  height: 100% !important;
  min-height: 300px !important;
  position: relative !important;
}
</style>
