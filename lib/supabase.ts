import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Anon key is PUBLIC (shipped in every build) — hardcoding as a fallback so
// local release APKs don't break when .env is missing or mis-loaded.
const FALLBACK_URL = 'https://vlwppdpodavowfnyhtkh.supabase.co';
const FALLBACK_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZsd3BwZHBvZGF2b3dmbnlodGtoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAxMjE4NTcsImV4cCI6MjA4NTY5Nzg1N30.OaEap83s2sxAbuTnyhNVKZnZJwvifLyy9kIBm7rikrA';

// Always use the hardcoded values — anon key is public and must be stable.
// (process.env version was being corrupted somewhere between .env and the bundle.)
const supabaseUrl = FALLBACK_URL;
const supabaseAnonKey = FALLBACK_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('🔴 Supabase Configuration Error:');
  console.error(`📍 URL: ${supabaseUrl ? '✅ Found' : '❌ Missing'}`);
  console.error(`🔑 Key: ${supabaseAnonKey ? '✅ Found' : '❌ Missing'}`);
  console.error('💡 Check EAS build configuration or .env file');
}

const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    SecureStore.deleteItemAsync(key);
  },
};

// Use placeholder values if env vars are missing so the app boots and shows an
// error state instead of crashing. All API calls will fail gracefully.
export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey,
  {
    auth: {
      storage: Platform.OS === 'web' ? localStorage : ExpoSecureStoreAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);
