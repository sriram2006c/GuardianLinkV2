export type WearableOptions = {
  serviceUuid?: BluetoothServiceUUID;
  characteristicUuid?: BluetoothCharacteristicUUID;
  nameFilter?: string;
};

export type WearableConnection = {
  device: BluetoothDevice;
  server: BluetoothRemoteGATTServer;
  disconnect: () => void;
  getBatteryLevel?: () => Promise<number | null>;
};

export async function connectWearable(opts: WearableOptions = {}, onSOS?: () => void): Promise<WearableConnection> {
  if (!('bluetooth' in navigator)) throw new Error('Web Bluetooth API not available in this browser.');

  const filters: Array<Record<string, unknown>> = [];
  if (opts.nameFilter) filters.push({ namePrefix: opts.nameFilter });

  const optionalServices: BluetoothServiceUUID[] = [];
  if (opts.serviceUuid) optionalServices.push(opts.serviceUuid);
  optionalServices.push('battery_service');

  // navigator.bluetooth may not be fully typed in some TS setups
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const device = await (navigator as any).bluetooth.requestDevice({
    filters: filters.length ? filters : undefined,
    acceptAllDevices: filters.length === 0,
    optionalServices
  });

  if (!device) throw new Error('No device selected');

  const server = await device.gatt!.connect();

  let sosChar: BluetoothRemoteGATTCharacteristic | null = null;

  const sosListener = (ev: Event) => {
    const target = ev.target as BluetoothRemoteGATTCharacteristic | null;
    const val = target?.value;
    if (!val) return;
    try {
      const b = val.getUint8(0);
      if (b === 1 && onSOS) onSOS();
    } catch (e: unknown) {
      console.warn(e);
    }
  };

  if (opts.serviceUuid && opts.characteristicUuid) {
    try {
      const service = await server.getPrimaryService(opts.serviceUuid);
      sosChar = await service.getCharacteristic(opts.characteristicUuid);
      if (sosChar) {
        await sosChar.startNotifications();
        sosChar.addEventListener('characteristicvaluechanged', sosListener);
      }
    } catch (err) {
      console.warn('Custom service not found');
    }
  }

  const getBatteryLevel = async () => {
    try {
      const battService = await server.getPrimaryService('battery_service');
      const battChar = await battService.getCharacteristic('battery_level');
      const val = await battChar.readValue();
      return val.getUint8(0);
    } catch (err) {
      console.warn(err);
      return null;
    }
  };

  const disconnect = () => {
    try {
      if (sosChar) {
        sosChar.removeEventListener('characteristicvaluechanged', sosListener);
        sosChar.stopNotifications().catch((e) => console.warn(e));
      }
    } catch (e: unknown) {
      console.warn(e);
    }
    try {
      if (server && server.connected) server.disconnect();
    } catch (e: unknown) {
      console.warn(e);
    }
  };

  return { device, server, disconnect, getBatteryLevel };
}