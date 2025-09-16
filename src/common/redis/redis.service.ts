import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis, { Redis as RedisClient } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: RedisClient;
  private readonly logger = new Logger(RedisService.name);

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.client = new Redis({
      host: this.config.get<string>('REDIS_HOST', 'localhost'),
      port: this.config.get<number>('REDIS_PORT', 6379),
      password: this.config.get<string>('REDIS_PASSWORD') || undefined,
      retryStrategy(times: number) {
        return Math.min(times * 50, 2000);
      },
    });

    this.client.on('connect', () => this.logger.log('Redis connected'));
    this.client.on('ready',   () => this.logger.log('Redis ready'));
    this.client.on('error',   err => this.logger.error('Redis error', err));
    this.client.on('close',   ()  => this.logger.warn('Redis connection closed'));
  }

  async onModuleDestroy() {
    try {
      await this.client.quit();
      this.logger.log('Redis client disconnected');
    } catch (e) {
      this.logger.warn('Redis quit failed', e as any);
      try { await this.client.disconnect(); } catch {}
    }
  }

  // -------------------------
  // Existing methods
  // -------------------------
  async set(key: string, value: string, ttlSeconds?: number){
    if (ttlSeconds) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async del(key: string): Promise<number> {
    return this.client.del(key);
  }

  getClient(): RedisClient {
    return this.client;
  }

  // -------------------------
  // New helpers
  // -------------------------

  /** Atomic increment. Returns the new value. */
  async incr(key: string): Promise<number> {
    return this.client.incr(key);
  }

  /** Set expiry (seconds). Returns 1 if timeout was set, 0 if key does not exist. */
  async expire(key: string, seconds: number): Promise<number> {
    return this.client.expire(key, seconds);
  }

  /**
   * TTL in seconds.
   * -2 => key does not exist
   * -1 => key exists but has no expiration
   * >=0 => seconds to live
   */
  async ttl(key: string): Promise<number> {
    return this.client.ttl(key);
  }

  /**
   * SET key value NX [EX seconds]
   * Returns true if the key was set, false if it already exists.
   */
  async setNx(key: string, value: string, ttlSeconds?: number): Promise<boolean> {
    if (ttlSeconds && ttlSeconds > 0) {
      const res = await this.client.set(key, value, 'EX', ttlSeconds);
      return res === 'OK';
    }
    const res = await this.client.set(key, value, 'NX');
    return res === 'OK';
  }

  // Optional: JSON helpers used in your OTP code
  async setJSON(key: string, obj: any, ttlSeconds?: number) {
    return this.set(key, JSON.stringify(obj), ttlSeconds);
  }
  async getJSON<T = any>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try { return JSON.parse(raw) as T; } catch { return null; }
  }

  // Optional: simple distributed lock (safe release)
  async acquireLock(lockKey: string, value: string, ttlSec: number): Promise<boolean> {
    return this.setNx(lockKey, value, ttlSec);
  }
  async releaseLock(lockKey: string, value: string): Promise<boolean> {
    // release only if value matches (atomic with Lua)
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    const res = await this.client.eval(script, 1, lockKey, value);
    return res === 1;
  }
}
