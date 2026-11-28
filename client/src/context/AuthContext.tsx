import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: string;
  roles: string[];
  avatarUrl?: string;
  status?: string;
  lastLoginAt?: string;
}

export interface UserContextAffiliation {
  trainingCentre?: {
    id: string;
    code: string;
    name: string;
    district?: string;
    districtCode?: string;
    accreditationNo?: string;
  } | null;
  district?: {
    id: string;
    code: string;
    name: string;
    state?: string;
  } | null;
  candidateProfile?: {
    id: string;
    registrationNo: string;
    gender?: string;
    guardianName?: string;
  } | null;
}

interface AuthContextType {
  user: UserProfile | null;
  context: UserContextAffiliation | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ primaryRole: string }>;
  logout: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [context, setContext] = useState<UserContextAffiliation | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('skillpass_token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Configure Axios defaults when token updates
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      localStorage.setItem('skillpass_token', token);
    } else {
      delete axios.defaults.headers.common['Authorization'];
      localStorage.removeItem('skillpass_token');
    }
  }, [token]);

  // Initial check on mount: verify token validity against GET /api/auth/me
  useEffect(() => {
    const verifyStoredAuth = async () => {
      const storedToken = localStorage.getItem('skillpass_token');
      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      try {
        axios.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
        const response = await axios.get('/api/auth/me');
        if (response.data?.user) {
          setUser(response.data.user);
          setContext(response.data.context || null);
          setToken(storedToken);
        } else {
          setUser(null);
          setContext(null);
          setToken(null);
        }
      } catch (error) {
        console.warn('Session verification failed, resetting credentials.');
        setUser(null);
        setContext(null);
        setToken(null);
        localStorage.removeItem('skillpass_token');
      } finally {
        setIsLoading(false);
      }
    };

    verifyStoredAuth();
  }, []);

  const login = async (email: string, password: string): Promise<{ primaryRole: string }> => {
    setIsLoading(true);
    try {
      const response = await axios.post('/api/auth/login', {
        email: email.trim(),
        password,
      });

      const { token: receivedToken, user: receivedUser, context: receivedContext } = response.data;

      setToken(receivedToken);
      setUser(receivedUser);
      setContext(receivedContext);
      localStorage.setItem('skillpass_token', receivedToken);
      axios.defaults.headers.common['Authorization'] = `Bearer ${receivedToken}`;

      return { primaryRole: receivedUser.role };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      const storedToken = localStorage.getItem('skillpass_token');
      if (storedToken) {
        await axios.post('/api/auth/logout', {}).catch(() => {});
      }
    } finally {
      setUser(null);
      setContext(null);
      setToken(null);
      localStorage.removeItem('skillpass_token');
      delete axios.defaults.headers.common['Authorization'];
    }
  };

  const refreshUserProfile = async () => {
    try {
      const response = await axios.get('/api/auth/me');
      if (response.data?.user) {
        setUser(response.data.user);
        setContext(response.data.context || null);
      }
    } catch (err) {
      console.error('Failed to refresh user profile:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        context,
        token,
        isLoading,
        login,
        logout,
        refreshUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

