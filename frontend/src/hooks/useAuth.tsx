import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'LEARNER' | 'MENTOR' | 'ADMIN' | string;
  bio?: string | null;
  avatarUrl?: string | null;
  timezone?: string;
  weeklyGoalMinutes: number;
  isActive: boolean;
  lastSeenAt?: string | null;
  createdAt: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, timezone?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (data: Partial<User>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const token = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (!token) {
      setLoading(false);
      return;
    }

    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        localStorage.removeItem('user');
      }
    }

    api
      .get('/auth/me')
      .then((response) => {
        if (cancelled) return;
        const fresh: User = { ...response.data.user, isActive: response.data.user.isActive ?? true };
        localStorage.setItem('user', JSON.stringify(fresh));
        setUser(fresh);
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const { user: userData, token } = response.data;
      const normalized: User = {
        ...userData,
        isActive: userData.isActive ?? true,
        weeklyGoalMinutes: userData.weeklyGoalMinutes ?? 120,
      };

      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(normalized));
      setUser(normalized);

      toast.success(`Welcome back, ${normalized.name.split(' ')[0]}!`);
      navigate(normalized.role === 'ADMIN' ? '/admin' : '/dashboard');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Login failed'));
      throw error;
    }
  };

  const register = async (name: string, email: string, password: string, timezone?: string) => {
    try {
      const response = await api.post('/auth/register', { name, email, password, timezone });
      const { user: userData, token } = response.data;
      const normalized: User = {
        ...userData,
        isActive: userData.isActive ?? true,
        weeklyGoalMinutes: userData.weeklyGoalMinutes ?? 120,
      };

      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(normalized));
      setUser(normalized);

      toast.success('Account created successfully!');
      navigate('/dashboard');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Registration failed'));
      throw error;
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore logout API errors – clear the local session regardless.
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
      toast.success('Logged out successfully');
      navigate('/login');
    }
  };

  const updateUser = async (data: Partial<User>) => {
    try {
      const response = await api.patch('/users/me', data);
      const updatedUser = response.data.user as User;

      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      toast.success('Profile updated successfully');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update profile'));
      throw error;
    }
  };

  const refreshUser = async () => {
    try {
      const response = await api.get('/auth/me');
      const fresh = response.data.user as User;
      localStorage.setItem('user', JSON.stringify(fresh));
      setUser(fresh);
    } catch {
      // Ignore refresh failures
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
