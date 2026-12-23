import React, { createContext, useContext, useState, ReactNode } from 'react';

interface RegistrationContextType {
  deviceId: string | null;
  doctorId: string | null;
  deviceName: string | null;
  doctorName: string | null;
  roomId: string | null;
  /** ISO time the session ends itself (null: unknown). */
  endsAt: string | null;
  setRegistrationContext: (data: {
    deviceId: string;
    doctorId: string;
    deviceName: string;
    doctorName: string;
    roomId?: string;
    /** Omit to keep the current value. */
    endsAt?: string | null;
  }) => void;
  setSessionEndsAt: (endsAt: string | null) => void;
  clearRegistrationContext: () => void;
}

const RegistrationContext = createContext<RegistrationContextType | undefined>(undefined);

// eslint-disable-next-line react-refresh/only-export-components
export const useRegistrationContext = () => {
  const context = useContext(RegistrationContext);
  if (!context) {
    throw new Error('useRegistrationContext must be used within a RegistrationProvider');
  }
  return context;
};

interface RegistrationProviderProps {
  children: ReactNode;
}

export const RegistrationProvider: React.FC<RegistrationProviderProps> = ({ children }) => {
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [doctorName, setDoctorName] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [endsAt, setEndsAt] = useState<string | null>(null);

  const setRegistrationContext = (data: {
    deviceId: string;
    doctorId: string;
    deviceName: string;
    doctorName: string;
    roomId?: string;
    endsAt?: string | null;
  }) => {
    setDeviceId(data.deviceId);
    setDoctorId(data.doctorId);
    setDeviceName(data.deviceName);
    setDoctorName(data.doctorName);
    setRoomId(data.roomId || null);
    if (data.endsAt !== undefined) setEndsAt(data.endsAt);
  };

  const clearRegistrationContext = () => {
    setDeviceId(null);
    setDoctorId(null);
    setDeviceName(null);
    setDoctorName(null);
    setRoomId(null);
    setEndsAt(null);
  };

  return (
    <RegistrationContext.Provider
      value={{
        deviceId,
        doctorId,
        deviceName,
        doctorName,
        roomId,
        endsAt,
        setRegistrationContext,
        setSessionEndsAt: setEndsAt,
        clearRegistrationContext,
      }}
    >
      {children}
    </RegistrationContext.Provider>
  );
};
