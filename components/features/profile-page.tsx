'use client';

import { maxName, maxBio } from '@/lib/profile-fields';
import { passwordRule } from '@/lib/password-policy';

import Image from 'next/image';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, UserPlus } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/components/features/auth-provider';

export function ProfilePage() {
  const router = useRouter();
  const { logout, userEmail } = useAuth();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [preparingImage, setPreparingImage] = useState(false);
  const [friendInput, setFriendInput] = useState('');
  const [profileStatus, setProfileStatus] = useState('');
  const [passwordStatus, setPasswordStatus] = useState('');
  const [friendStatus, setFriendStatus] = useState('');
  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const [isPasswordSaving, setIsPasswordSaving] = useState(false);
  const [isFriendSaving, setIsFriendSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [friends, setFriends] = useState<
    {
      id: number;
      displayName: string;
      username: string;
      email: string;
    }[]
  >([]);

  const activeEmail = userEmail ?? '';

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      try {
        const response = await fetch('/api/profile', {
          method: 'GET',
          cache: 'no-store'
        });

        if (cancelled) return;


        if (!response.ok) {
          throw new Error(`Profile load failed (${response.status})`);
        }

        const data = (await response.json()) as {
          profile?: {
            name?: string;
            bio?: string;
            avatar?: string | null;
          } | null;
        };

        if (cancelled || !data.profile) return;
        setName(data.profile.name ?? '');
        setBio(data.profile.bio ?? '');
        setAvatar(data.profile.avatar ?? null);
        setProfileLoaded(true);
      } catch (error) {
        console.error('Profile load failed:', error);
        if (!cancelled) {
          setProfileStatus('Unable to load profile data from database.');
        }
      }
    };

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [activeEmail]);

  useEffect(() => {
    let cancelled = false;

    const loadFriends = async () => {
      try {
        const params = new URLSearchParams({ userEmail: activeEmail });
        const response = await fetch(`/api/friends?${params.toString()}`, {
          method: 'GET',
          cache: 'no-store'
        });

        if (cancelled) return;
        if (!response.ok) {
          throw new Error(`Friends load failed (${response.status})`);
        }

        const data = (await response.json()) as {
          friends?: {
            id?: number;
            displayName?: string;
            username?: string;
            email?: string;
          }[];
        };

        const rows = Array.isArray(data.friends)
          ? data.friends.map((friend) => ({
              id: Number(friend.id ?? 0),
              displayName: friend.displayName?.trim() || friend.username?.trim() || 'Unknown',
              username: friend.username?.trim() || '',
              email: friend.email?.trim() || ''
            }))
          : [];

        setFriends(rows);
      } catch (error) {
        console.error('Friends load failed:', error);
      }
    };

    void loadFriends();
    return () => {
      cancelled = true;
    };
  }, [activeEmail]);

  const onImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 ** 2) {
      setProfileStatus('Choose a PNG, JPEG or WebP file up to 5 MB.');
      return;
    }

    setPreparingImage(true);
    setProfileStatus('');
    try {
      const image = await createImageBitmap(file);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas unavailable');
        const edge = Math.min(image.width, image.height);
        context.drawImage(image, (image.width - edge) / 2, (image.height - edge) / 2,
          edge, edge, 0, 0, 256, 256);
        setAvatar(canvas.toDataURL('image/png'));
      } finally {
        image.close();
      }
    } catch {
      setProfileStatus('Unable to read this image. Please choose another.');
    } finally {
      setPreparingImage(false);
    }
  };

  const saveProfile = async () => {
    setIsProfileSaving(true);
    setProfileStatus('');

    try {
      const response = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          avatar,
          bio
        })
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || `Save failed (${response.status})`);
      }

      const { profile } = await response.json();
      setAvatar(profile.avatar);
      setName(profile.name);
      setBio(profile.bio);
      setProfileStatus('Profile saved.');
    } catch (error) {
      console.error('Profile save failed:', error);
      setProfileStatus(error instanceof Error ? error.message : 'Unable to save profile.');
    } finally {
      setIsProfileSaving(false);
    }
  };

  const changePassword = async () => {
    if (!currentPassword || !newPassword) {
      setPasswordStatus('Enter your current and new password.');
      return;
    }

    setIsPasswordSaving(true);
    setPasswordStatus('');

    try {
      const response = await fetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword
        })
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || `Password change failed (${response.status})`);
      }

      setCurrentPassword('');
      setNewPassword('');
      setPasswordStatus('Password updated successfully.');
    } catch (error) {
      console.error('Password change failed:', error);
      setPasswordStatus(
        error instanceof Error ? error.message : 'Unable to change password.'
      );
    } finally {
      setIsPasswordSaving(false);
    }
  };

  const addFriend = async (event: FormEvent) => {
    event.preventDefault();
    const nextFriendIdentifier = friendInput.trim().toLowerCase();

    if (!nextFriendIdentifier) {
      setFriendStatus('Enter a valid username or email.');
      return;
    }

    setIsFriendSaving(true);
    setFriendStatus('');

    try {
      const response = await fetch('/api/friends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: activeEmail,
          friendIdentifier: nextFriendIdentifier
        })
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || `Add friend failed (${response.status})`);
      }

      const data = (await response.json()) as {
        alreadyExists?: boolean;
        friend?: {
          id?: number;
          displayName?: string;
          username?: string;
          email?: string;
        };
      };

      const savedFriend = data.friend
        ? {
            id: Number(data.friend.id ?? 0),
            displayName:
              data.friend.displayName?.trim() || data.friend.username?.trim() || 'Unknown',
            username: data.friend.username?.trim() || '',
            email: data.friend.email?.trim() || ''
          }
        : null;

      if (data.alreadyExists) {
        const label = nextFriendIdentifier.includes('@')
          ? nextFriendIdentifier
          : `@${nextFriendIdentifier}`;
        setFriendStatus(`${label} is already in your friends list.`);
      } else {
        const label = nextFriendIdentifier.includes('@')
          ? nextFriendIdentifier
          : `@${nextFriendIdentifier}`;
        setFriendStatus(`${label} saved to your friends list.`);
      }

      if (savedFriend) {
        setFriends((prev) => {
          const exists = prev.some((item) => item.id === savedFriend.id);
          if (exists) return prev;
          return [savedFriend, ...prev];
        });
      }
      setFriendInput('');
    } catch (error) {
      console.error('Add friend failed:', error);
      setFriendStatus(error instanceof Error ? error.message : 'Unable to save friend.');
    } finally {
      setIsFriendSaving(false);
    }
  };

  const onSignOut = async () => {
    try {
      await logout();
      router.replace('/login');
    } catch {
      setProfileStatus('Unable to sign out. Check your connection and retry.');
    }
  };

  return (
    <div className="relative profile-glow-slow xl:h-[calc(100dvh-9rem)] xl:overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-20 top-10 h-56 w-56 rounded-full bg-[var(--accent)]/10 blur-3xl" />
        <div className="absolute -right-16 bottom-4 h-64 w-64 rounded-full bg-[var(--accent-3)]/10 blur-3xl" />
      </div>

      <div className="relative grid h-full gap-5 lg:grid-cols-2">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="h-full"
        >
          <Card className="tech-card relative h-full overflow-hidden">
            <div className="pointer-events-none absolute inset-0 opacity-40">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(0,255,65,0.09),transparent_45%)]" />
              <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,transparent,transparent_15px,rgba(255,255,255,0.03)_16px)]" />
            </div>

            <div className="relative flex h-full min-h-0 flex-col gap-4 lg:gap-5">
              <div className="flex items-center justify-between gap-2">
                <h1 className="hud-title text-2xl">Profile</h1>
                <Button variant="secondary" onClick={onSignOut} disabled={isProfileSaving}>
                  <LogOut className="mr-2 h-4 w-4" /> Sign Out
                </Button>
              </div>

              <p className="text-xs font-mono uppercase tracking-[0.14em] text-[var(--text-soft)]">
                Connected account: {activeEmail}
              </p>

              <div className="flex justify-center py-1">
                <Image
                  src={avatar ?? '/unisex-avatar.svg'}
                  alt="Profile avatar"
                  width={112}
                  height={112}
                  className="rounded-sm border border-white/15 object-cover shadow-[0_0_18px_rgba(0,255,65,0.12)]"
                />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                <div className="space-y-3">
                  <Input disabled={!profileLoaded || isProfileSaving} maxLength={maxName} value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" />
                  <Input disabled={!profileLoaded || isProfileSaving} maxLength={maxBio} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Bio" />
                  <p className="text-xs soft-text">Name {name.length}/{maxName} · Bio {bio.length}/{maxBio}</p>
                  <Input type="file" disabled={!profileLoaded || isProfileSaving || preparingImage}
                    accept="image/png,image/jpeg,image/webp" onChange={onImageChange} />
                  {avatar && <Button variant="secondary" disabled={isProfileSaving || preparingImage}
                    onClick={() => setAvatar(null)}>Remove picture</Button>}
                  <Button className="w-full" onClick={saveProfile} disabled={!profileLoaded || isProfileSaving || preparingImage}>
                    {isProfileSaving ? 'Saving...' : 'Save Profile'}
                  </Button>
                  <Input
                    type="password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    placeholder="Current password"
                  />
                  <p className="text-xs soft-text">{passwordRule}</p>
                  <Input
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="New password"
                  />
                  <Button className="w-full" onClick={changePassword} disabled={isPasswordSaving}>
                    {isPasswordSaving ? 'Updating...' : 'Change Password'}
                  </Button>
                </div>

                {profileStatus ? <p className="mt-3 text-sm soft-text">{profileStatus}</p> : null}
                {passwordStatus ? <p className="mt-2 text-sm soft-text">{passwordStatus}</p> : null}
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut', delay: 0.06 }}
          className="h-full"
        >
          <Card className="tech-card relative h-full overflow-hidden">
            <div className="pointer-events-none absolute inset-0 opacity-40">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(0,255,65,0.09),transparent_45%)]" />
              <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,transparent,transparent_15px,rgba(255,255,255,0.03)_16px)]" />
            </div>

            <div className="relative flex h-full min-h-0 flex-col">
              <div className="flex items-center justify-center gap-2">
                <UserPlus className="h-5 w-5 text-[var(--accent)]" />
                <h2 className="hud-title text-xl">Add Friend</h2>
              </div>

              <form onSubmit={addFriend} className="mt-4 space-y-3">
                <Input
                  type="text"
                  value={friendInput}
                  onChange={(event) => setFriendInput(event.target.value)}
                  placeholder="Enter friend username or email"
                />
                <Button className="w-full" type="submit" disabled={isFriendSaving}>
                  {isFriendSaving ? 'Saving...' : 'Send Friend Request'}
                </Button>
              </form>

              {friendStatus ? <p className="mt-3 text-sm soft-text">{friendStatus}</p> : null}

              <div className="mt-4 flex-1 min-h-0 overflow-y-auto pr-1">
                <div className="space-y-2">
                  <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--text-soft)]">
                    Your friends
                  </p>
                  {friends.length > 0 ? (
                    friends.map((friend) => (
                      <div
                        key={`${friend.id}-${friend.username}`}
                        className="rounded-sm border border-white/10 bg-black/45 px-3 py-2"
                      >
                        <p className="font-mono text-sm uppercase tracking-[0.08em] text-[var(--text)]">
                          {friend.displayName}
                        </p>
                        <p className="text-xs soft-text">
                          @{friend.username}
                          {friend.email ? ` • ${friend.email}` : ''}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm soft-text">No friends added yet.</p>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );

}
