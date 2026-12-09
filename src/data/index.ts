import { supabase } from '../lib/supabase';
import { localBackend } from './localBackend';
import { withOffline } from './offline';
import { createSupabaseBackend } from './supabaseBackend';
import type { Backend } from './types';

const cloud = supabase ? withOffline(createSupabaseBackend(supabase)) : null;

export const backend: Backend = cloud ?? localBackend;

/** Gửi các đơn đang chờ (bán lúc mất mạng). Trả về số đơn đã gửi. */
export const flushOutbox = () => (cloud ? cloud.flush() : Promise.resolve(0));
