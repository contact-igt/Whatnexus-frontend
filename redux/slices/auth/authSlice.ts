import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface User {
  email: string;
  role: string;
  name?: string;
  username?: string;
  tenant_user_id?: string;
  tenant_id?: string;
  organization?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: User | null;
  whatsappApiDetails: any | null;
  activationToken: string | null;
  activeTabData: string;
  activeStatus: any;
  currentStatusDataState: any;
  accountErrorMessage: string | null;
  sessionInitialized: boolean;
  sessionVersion: number;
}

const initialState: AuthState = {
  token: null,
  refreshToken: null,
  user: null,
  whatsappApiDetails: null,
  activationToken: null,
  activeTabData: 'dashboard',
  activeStatus: 'pending',
  currentStatusDataState: null,
  accountErrorMessage: null,
  sessionInitialized: false,
  sessionVersion: 0,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuthData: (
      state,
      action: PayloadAction<{ token: string; refreshToken: string; user: User | null; preserveSession?: boolean }>
    ) => {
      if (!action.payload.preserveSession) state.sessionVersion += 1;
      state.token = action.payload.token;
      state.refreshToken = action.payload.refreshToken;
      state.user = action.payload.user;
      state.sessionInitialized = true;
    },
    setSessionInitialized: (state, action: PayloadAction<boolean>) => {
      state.sessionInitialized = action.payload;
    },
    setActiveTabData: (state, action: PayloadAction<string>) => {
      state.activeTabData = action.payload;
    },
    setWhatsAppApiDetails: (state, action: PayloadAction<{ apiDetails: any } | null>) => {
      state.whatsappApiDetails = action.payload;
    },
    setActivationToken: (state, action: PayloadAction<string>) => {
      state.activationToken = action.payload;
    },
    setCurrentStatusData: (state, action: PayloadAction<any>) => {
      state.currentStatusDataState = action.payload;
    },
    setActiveStatus: (state, action: PayloadAction<any>) => {
      state.activeStatus = action.payload;
    },
    resetActiveStatus: (state) => {
      state.activeStatus = "pending";
      state.currentStatusDataState = null;
    },
    updateUserData: (state, action: PayloadAction<User>) => {
      state.user = action.payload;
    },
    updateWebhookStatus: (state, action: PayloadAction<boolean>) => {
      if (state.user) {
        state.user.webhook_verified = action.payload;
      }
    },
    updateUserPreferences: (state, action: PayloadAction<Record<string, any>>) => {
      if (state.user) {
        state.user.preferences = { ...(state.user.preferences || {}), ...action.payload };
      }
    },
    clearAuthData: (state) => {
      state.sessionVersion += 1;
      state.token = null;
      state.refreshToken = null;
      state.user = null;
      state.whatsappApiDetails = null;
      state.activationToken = null;
      state.activeTabData = 'dashboard';
      state.activeStatus = 'pending';
      state.currentStatusDataState = null;
      state.accountErrorMessage = null;
      state.sessionInitialized = true;
    },
    setAccountError: (state, action: PayloadAction<string>) => {
      state.accountErrorMessage = action.payload;
    },
    clearAccountError: (state) => {
      state.accountErrorMessage = null;
    },
  },
});

export const { setAuthData, setSessionInitialized, clearAuthData, setWhatsAppApiDetails, setActiveTabData, setActivationToken, setCurrentStatusData, setActiveStatus, resetActiveStatus, updateUserData, updateWebhookStatus, updateUserPreferences, setAccountError, clearAccountError } = authSlice.actions;
export default authSlice.reducer;
