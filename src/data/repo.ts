import { supabase } from '../lib/supabase';
import { localRepo } from './localRepo';
import { createSupabaseRepo } from './supabaseRepo';
import type { ProductRepo } from './types';

export const repo: ProductRepo = supabase ? createSupabaseRepo(supabase) : localRepo;
