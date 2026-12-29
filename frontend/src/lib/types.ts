export type Role = 'ADMIN' | 'VENDOR';
export type User = { id: string; name: string; email: string; role: Role };
export type Point = { latitude: number; longitude: number };
export const services = [
  ['TOWING', 'Towing'],
  ['BATTERY', 'Battery & jump start'],
  ['TYRE', 'Flat tyre'],
  ['FUEL', 'Fuel assistance'],
  ['LOCKOUT', 'Vehicle lockout'],
  ['MECHANICAL', 'Mechanical fault'],
  ['UNKNOWN', 'Not sure yet'],
] as const;
export const vehicles = [
  ['CAR', 'Car'],
  ['MOTORCYCLE', 'Motorcycle'],
  ['VAN', 'Van'],
  ['SUV', 'SUV'],
  ['LIGHT_TRUCK', 'Light truck'],
] as const;
export type Service = (typeof services)[number][0];
export type Vehicle = (typeof vehicles)[number][0];
export const serviceName = (value: string) => services.find((x) => x[0] === value)?.[1] ?? value;
export const vehicleName = (value: string) => vehicles.find((x) => x[0] === value)?.[1] ?? value;
export type Provider = Point & {
  branchId: string;
  vendorId: string;
  name: string;
  branchName: string;
  address: string;
  distanceKm: number;
  coverageKm: number;
  isDemo: boolean;
};
export type Booking = {
  reference: string;
  service: Service;
  vehicleType: Vehicle;
  status: 'REQUESTED' | 'CONFIRMED' | 'CANCELLED';
  createdAt: string;
  branch?: { name: string; vendor: { name: string; isDemo?: boolean } };
  events: { status: string; createdAt: string }[];
  landmark?: string;
};
export type Evidence = { id: string; type: string; originalName: string; size: number };
export type Branch = Point & {
  id: string;
  name: string;
  address: string;
  approved: boolean;
  availability: 'ONLINE' | 'OFFLINE';
  coverageKm: number;
  capacity: number;
  reserved: number;
  offerings: { service: Service; vehicleTypes: Vehicle[] }[];
};
export type Vendor = {
  id: string;
  name: string;
  registrationNo: string;
  phone: string;
  address: string;
  verification: 'PENDING' | 'APPROVED' | 'REJECTED';
  accountStatus: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  reviewNote?: string;
  isDemo: boolean;
  branches: Branch[];
  evidence: Evidence[];
  createdAt: string;
};
export type AdminBooking = {
  id: string;
  reference: string;
  name: string;
  phone: string;
  service: Service;
  vehicleType: Vehicle;
  status: Booking['status'];
  createdAt: string;
  landmark?: string;
  branch?: { name: string; vendor: { name: string } };
};
