// src/utils/smartCube/smartCubeDriverManager.js
// Multi-brand Smart-Cube driver orchestrator (GAN, GoCube, QiYi, MoYu AI).

import {
  SmartCubeDriver,
  SMART_CUBE_BRANDS,
  SMART_CUBE_BRAND_LABELS,
  MacRequiredError
} from './smartCubeDriver.js';
import {
  GanBleDriver,
  GAN_CIC_LIST,
  GAN_SERVICES,
  GAN_GEN4_SERVICE,
  GAN_GEN4_SERVICE_SIG,
  GAN_GEN4_SERVICE_ALIAS,
  GAN_GEN4_COMMAND_CHARACTERISTIC,
  GAN_GEN4_STATE_CHARACTERISTIC,
  GAN_GEN3_SERVICE,
  GAN_GEN2_SERVICE,
  GAN_GEN2_SERVICE_ALT,
  GAN_GEN2_COMMAND_CHARACTERISTIC,
  GAN_GEN2_STATE_CHARACTERISTIC,
  extractMacFromManufacturerData
} from './ganBleDriver.js';
import { toUuid128 } from './ganProtocol.js';
import {
  GoCubeDriver,
  GOCUBE_SERVICE,
  GOCUBE_WRITE_CHARACTERISTIC,
  GOCUBE_NOTIFY_CHARACTERISTIC,
  GOCUBE_NAME_PREFIXES
} from './drivers/goCubeDriver.js';
import {
  QiYiDriver,
  QIYI_SERVICE,
  QIYI_CHARACTERISTIC,
  QIYI_NAME_PREFIXES
} from './drivers/qiyiDriver.js';
import {
  MoyuDriver,
  MOYU_SERVICES,
  MOYU_WCU_SERVICE_8535,
  MOYU_WCU_SERVICE_7735,
  MOYU_CLASSIC_SERVICE,
  MOYU_NAME_PREFIXES
} from './drivers/moyuDriver.js';
import { loadCachedMac, isValidMacAddress, formatMacAddress } from './macAddressUtils.js';

export { SMART_CUBE_BRANDS, SMART_CUBE_BRAND_LABELS, MacRequiredError };

export const BRAND_REQUIRES_MAC = Object.freeze({
  gan: true,
  gocube: false,
  qiyi: true,
  moyu: true
});

const GAN_NAME_REGEX = /^(gan|mg|aicube)/i;
const GOCUBE_NAME_REGEX = /^(gocube|rubiks)/i;
const QIYI_NAME_REGEX = /^(qy-sc|qiyi)/i;
const MOYU_NAME_REGEX = /^(wcu_my|mhc|moyu|weilong)/i;

function normalizeCharsMap(serviceCharsMap) {
  const normalized = new Map();
  if (!serviceCharsMap) return normalized;
  const entries = serviceCharsMap instanceof Map
    ? serviceCharsMap.entries()
    : Object.entries(serviceCharsMap);
  for (const [svcUuid, chars] of entries) {
    const key = toUuid128(svcUuid);
    const set = new Set();
    if (Array.isArray(chars) || chars instanceof Set) {
      for (const c of chars) {
        const uuid = typeof c === 'string' ? c : c?.uuid;
        if (uuid) set.add(toUuid128(uuid));
      }
    }
    normalized.set(key, set);
  }
  return normalized;
}

/**
 * Detects Smart-Cube brand from device name, discovered GATT services, and optional service->chars map.
 * @param {{ name?: string }} [device]
 * @param {Array<string|{ uuid: string }>} [discoveredServices]
 * @param {Map|Record<string, Array>|null} [serviceCharsMap]
 * @returns {'gan'|'gocube'|'qiyi'|'moyu'}
 */
export function detectDriverBrand(device = null, discoveredServices = [], serviceCharsMap = null) {
  const name = String(device?.name || '').trim();
  const serviceSet = new Set(
    (discoveredServices || [])
      .map((s) => (typeof s === 'string' ? s : s?.uuid))
      .filter(Boolean)
      .map((u) => toUuid128(u))
  );
  const charsMap = normalizeCharsMap(serviceCharsMap);

  // 1. MoYu AI (WCU_MY32 both 8535 & 7735 variants + classic 0x1000)
  if (
    MOYU_NAME_REGEX.test(name) ||
    serviceSet.has(toUuid128(MOYU_WCU_SERVICE_8535)) ||
    serviceSet.has(toUuid128(MOYU_WCU_SERVICE_7735)) ||
    serviceSet.has(toUuid128(MOYU_CLASSIC_SERVICE))
  ) {
    return 'moyu';
  }

  // 2. GoCube / Rubik's Connected (disambiguate shared Nordic UART 6e400001 from GAN Gen2)
  if (GOCUBE_NAME_REGEX.test(name)) {
    return 'gocube';
  }
  const nordicUuid = toUuid128(GOCUBE_SERVICE);
  if (serviceSet.has(nordicUuid) || serviceSet.has(toUuid128(GOCUBE_NOTIFY_CHARACTERISTIC))) {
    const nordicChars = charsMap.get(nordicUuid);
    if (nordicChars && nordicChars.size > 0) {
      if (
        nordicChars.has(toUuid128(GOCUBE_NOTIFY_CHARACTERISTIC)) ||
        nordicChars.has(toUuid128(GOCUBE_WRITE_CHARACTERISTIC))
      ) {
        return 'gocube';
      }
      if (
        nordicChars.has(toUuid128(GAN_GEN2_STATE_CHARACTERISTIC)) ||
        nordicChars.has(toUuid128(GAN_GEN2_COMMAND_CHARACTERISTIC))
      ) {
        return 'gan';
      }
    }
    if (!GAN_NAME_REGEX.test(name)) {
      return 'gocube';
    }
  }

  // 3. QiYi (name or 0xFFF0 with 0xFFF6 and NO 0xFFF5)
  if (QIYI_NAME_REGEX.test(name)) {
    return 'qiyi';
  }
  const fff0Uuid = toUuid128(QIYI_SERVICE);
  if (serviceSet.has(fff0Uuid)) {
    const fff0Chars = charsMap.get(fff0Uuid);
    if (fff0Chars && fff0Chars.size > 0) {
      const hasFff6 = fff0Chars.has(toUuid128(QIYI_CHARACTERISTIC));
      const hasFff5 = fff0Chars.has(toUuid128(GAN_GEN4_COMMAND_CHARACTERISTIC));
      if (hasFff6 && !hasFff5) {
        return 'qiyi';
      }
      if (hasFff5) {
        return 'gan';
      }
    }
  }

  // 4. GAN fallback (explicit GAN/MG/AiCube, Gen4/Gen3/Gen2 UUIDs, or default)
  if (
    GAN_NAME_REGEX.test(name) ||
    serviceSet.has(toUuid128(GAN_GEN4_SERVICE)) ||
    serviceSet.has(toUuid128(GAN_GEN4_SERVICE_SIG)) ||
    serviceSet.has(toUuid128(GAN_GEN4_SERVICE_ALIAS)) ||
    serviceSet.has(toUuid128(GAN_GEN3_SERVICE)) ||
    serviceSet.has(toUuid128(GAN_GEN2_SERVICE)) ||
    serviceSet.has(toUuid128(GAN_GEN2_SERVICE_ALT))
  ) {
    return 'gan';
  }

  return 'gan';
}

/**
 * Builds Web Bluetooth `requestDevice` options for `'auto'` (all 4 brands) or a specific brand.
 * @param {'auto'|'gan'|'gocube'|'qiyi'|'moyu'} [brand='auto']
 */
export function getMultiBrandRequestDeviceOptions(brand = 'auto') {
  if (brand === 'gan') return new GanBleDriver().getBluetoothRequestOptions();
  if (brand === 'gocube') return new GoCubeDriver().getBluetoothRequestOptions();
  if (brand === 'qiyi') return new QiYiDriver().getBluetoothRequestOptions();
  if (brand === 'moyu') return new MoyuDriver().getBluetoothRequestOptions();

  const prefixes = [
    'GAN', 'gan', 'MG', 'AiCube',
    ...GOCUBE_NAME_PREFIXES,
    ...QIYI_NAME_PREFIXES,
    ...MOYU_NAME_PREFIXES
  ];
  const cicFilters = GAN_CIC_LIST.map((companyIdentifier) => ({
    manufacturerData: [{ companyIdentifier }]
  }));
  const optionalServices = Array.from(new Set([
    ...GAN_SERVICES,
    GOCUBE_SERVICE,
    QIYI_SERVICE,
    ...MOYU_SERVICES,
    GAN_GEN4_STATE_CHARACTERISTIC
  ]));

  return {
    filters: [
      ...prefixes.map((namePrefix) => ({ namePrefix })),
      ...cicFilters
    ],
    optionalServices,
    optionalManufacturerData: GAN_CIC_LIST
  };
}

export class MultiBrandSmartCubeDriver extends SmartCubeDriver {
  constructor(options = {}) {
    super({
      ...options,
      brand: 'gan',
      requiresMac: true,
      macAddress: options.macAddress || loadCachedMac() || null
    });

    this.selectedBrand = options.selectedBrand || 'auto';
    this.activeBrand = null;
    this._macAddress = options.macAddress || loadCachedMac() || null;
    this._pendingDevice = null;
    this._pendingBrand = null;
    this._pendingServer = null;
    this._pendingServices = null;
    this._pendingIsRealHardware = false;

    this.drivers = options.drivers || {
      gan: new GanBleDriver(),
      gocube: new GoCubeDriver(),
      qiyi: new QiYiDriver(),
      moyu: new MoyuDriver()
    };

    this._wireDriverEvents();
  }

  _wireDriverEvents() {
    for (const [brandKey, drv] of Object.entries(this.drivers)) {
      drv.onStatusChange = (status, error) => {
        if (this.activeBrand === brandKey || (!this.activeBrand && brandKey === 'gan')) {
          this._emitStatus(status, error);
        }
      };
      drv.onMove = (payload) => {
        if (this.activeBrand === brandKey || (!this.activeBrand && brandKey === 'gan')) {
          this._emitMove(payload);
        }
      };
      drv.onFacelets = (facelets) => {
        if (this.activeBrand === brandKey || (!this.activeBrand && brandKey === 'gan')) {
          this._emitFacelets(facelets);
        }
      };
      drv.onGyro = (quat) => {
        if (this.activeBrand === brandKey || (!this.activeBrand && brandKey === 'gan')) {
          this._emitGyro(quat);
        }
      };
      drv.onBattery = (level) => {
        if (this.activeBrand === brandKey || (!this.activeBrand && brandKey === 'gan')) {
          this._emitBattery(level);
        }
      };
    }
  }

  get macAddress() {
    return this._macAddress;
  }

  set macAddress(val) {
    this._macAddress = val || null;
  }

  get brand() {
    return this.activeBrand || (this.selectedBrand !== 'auto' ? this.selectedBrand : 'gan');
  }

  set brand(_val) {
    // Derived from activeBrand / selectedBrand
  }

  get requiresMac() {
    return this.brandRequiresMac;
  }

  set requiresMac(_val) {
    // Derived from activeBrand / selectedBrand
  }

  get brandRequiresMac() {
    const target = this.activeBrand || (this.selectedBrand !== 'auto' ? this.selectedBrand : null);
    if (!target) return true;
    return Boolean(BRAND_REQUIRES_MAC[target]);
  }

  get device() {
    return this.getDriver().device || this._pendingDevice || null;
  }

  set device(_val) {
    // Managed by active driver
  }

  get server() {
    return this.getDriver().server || this._pendingServer || null;
  }

  set server(_val) {
    // Managed by active driver
  }

  get batteryLevel() {
    return this.getDriver().batteryLevel ?? null;
  }

  set batteryLevel(_val) {
    // Managed by active driver
  }

  setSelectedBrand(brand = 'auto') {
    if (brand === 'auto' || SMART_CUBE_BRANDS.includes(brand)) {
      this.selectedBrand = brand;
    }
  }

  getDriver(brand = null) {
    const resolved = (brand && brand !== 'auto' && this.drivers[brand])
      ? brand
      : (this.activeBrand || (this.selectedBrand !== 'auto' ? this.selectedBrand : 'gan'));
    return this.drivers[resolved] || this.drivers.gan;
  }

  setMacAddress(mac) {
    if (!mac) return;
    const normalized = isValidMacAddress(mac) ? formatMacAddress(mac) : mac;
    this._macAddress = normalized;
    for (const drv of Object.values(this.drivers)) {
      if (drv.requiresMac) {
        drv.setMacAddress(normalized);
      }
    }
  }

  getBluetoothRequestOptions(brand = this.selectedBrand) {
    return getMultiBrandRequestDeviceOptions(brand);
  }

  async _discoverGattServicesAndChars(device, isRealHardware) {
    let server = null;
    let discoveredServices = [];
    const maxAttempts = isRealHardware ? 3 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        server = await device.gatt.connect();
        if (typeof server.getPrimaryServices === 'function') {
          try {
            discoveredServices = await server.getPrimaryServices();
          } catch {
            discoveredServices = [];
          }
        }
        if (discoveredServices.length > 0 || !isRealHardware) {
          break;
        }
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
        }
      } catch (err) {
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
        } else {
          throw err;
        }
      }
    }

    const serviceCharsMap = new Map();
    const disambiguationTargets = new Set([
      toUuid128(QIYI_SERVICE),
      toUuid128(GOCUBE_SERVICE)
    ]);

    for (const svc of discoveredServices) {
      const uuid128 = toUuid128(svc.uuid);
      if (disambiguationTargets.has(uuid128) && typeof svc.getCharacteristics === 'function') {
        try {
          const chars = await svc.getCharacteristics();
          serviceCharsMap.set(uuid128, chars.map((c) => c.uuid));
        } catch {
          // Ignore char discovery error during detection
        }
      }
    }

    return { server, discoveredServices, serviceCharsMap };
  }

  async _tryWatchAdvertisementsForMac(device) {
    if (typeof device?.watchAdvertisements !== 'function') return null;
    try {
      return await new Promise((resolve) => {
        const abortController = new AbortController();
        const timer = setTimeout(() => {
          abortController.abort();
          resolve(null);
        }, 1200);
        const onAdv = (evt) => {
          const mac = extractMacFromManufacturerData(evt.manufacturerData);
          if (mac) {
            clearTimeout(timer);
            device.removeEventListener('advertisementreceived', onAdv);
            abortController.abort();
            resolve(mac);
          }
        };
        device.addEventListener('advertisementreceived', onAdv);
        device.watchAdvertisements({ signal: abortController.signal }).catch(() => {
          clearTimeout(timer);
          device.removeEventListener('advertisementreceived', onAdv);
          resolve(null);
        });
      });
    } catch {
      return null;
    }
  }

  async connect(deviceInstance = null, explicitMac = null, options = {}) {
    const requestedBrand = options.brand || this.selectedBrand || 'auto';
    let device = deviceInstance;
    let server = null;
    let discoveredServices = [];
    let resolvedBrand = null;
    let isRealHardware = typeof options.isRealHardware === 'boolean'
      ? options.isRealHardware
      : !deviceInstance;

    // Resume pending MAC-prompted connection without re-opening browser picker
    if (!device && this._pendingDevice && explicitMac) {
      device = this._pendingDevice;
      resolvedBrand = this._pendingBrand;
      server = this._pendingServer;
      discoveredServices = this._pendingServices || [];
      isRealHardware = this._pendingIsRealHardware;
    } else {
      this._clearPending();

      if (!device) {
        if (typeof navigator !== 'undefined' && navigator.bluetooth) {
          device = await navigator.bluetooth.requestDevice(
            this.getBluetoothRequestOptions(requestedBrand)
          );
        } else {
          throw new Error('NotFoundError: Web Bluetooth not available in this environment');
        }
      }

      const discovered = await this._discoverGattServicesAndChars(device, isRealHardware);
      server = discovered.server;
      discoveredServices = discovered.discoveredServices;
      resolvedBrand = requestedBrand !== 'auto'
        ? requestedBrand
        : detectDriverBrand(device, discoveredServices, discovered.serviceCharsMap);
    }

    const driver = this.getDriver(resolvedBrand);
    this.activeBrand = resolvedBrand;

    let resolvedMac = null;
    if (driver.requiresMac) {
      const candidates = [
        explicitMac,
        this._macAddress,
        loadCachedMac(),
        device.manufacturerData ? extractMacFromManufacturerData(device.manufacturerData) : null
      ];
      resolvedMac = candidates.find((m) => m && isValidMacAddress(m)) || null;

      if (!resolvedMac && isRealHardware) {
        const advMac = await this._tryWatchAdvertisementsForMac(device);
        if (advMac && isValidMacAddress(advMac)) {
          resolvedMac = advMac;
        }
      }

      if (!resolvedMac) {
        this._pendingDevice = device;
        this._pendingBrand = resolvedBrand;
        this._pendingServer = server;
        this._pendingServices = discoveredServices;
        this._pendingIsRealHardware = isRealHardware;
        throw new MacRequiredError(resolvedBrand, device?.name || '');
      }

      const formatted = formatMacAddress(resolvedMac);
      this._macAddress = formatted;
      driver.setMacAddress(formatted);
    }

    this._clearPending();
    const result = await driver.connect(device, {
      server,
      discoveredServices,
      isRealHardware
    });

    return {
      ...result,
      brand: resolvedBrand,
      macAddress: driver.requiresMac ? this._macAddress : null
    };
  }

  _clearPending() {
    this._pendingDevice = null;
    this._pendingBrand = null;
    this._pendingServer = null;
    this._pendingServices = null;
    this._pendingIsRealHardware = false;
  }

  disconnect() {
    this._clearPending();
    if (this.activeBrand && this.drivers[this.activeBrand]) {
      this.drivers[this.activeBrand].disconnect();
    } else {
      this.drivers.gan.disconnect();
    }
    this.activeBrand = null;
  }

  async requestFacelets() {
    return this.getDriver().requestFacelets();
  }

  async requestBattery() {
    return this.getDriver().requestBattery();
  }

  async requestHardware() {
    return this.getDriver().requestHardware();
  }

  async sendHardwareReset() {
    return this.getDriver().sendHardwareReset();
  }
}

export const smartCubeDriver = new MultiBrandSmartCubeDriver();
export default MultiBrandSmartCubeDriver;
