import {
  AtSign, AudioLines, Camera, Clapperboard, Cloud, CodeXml, Gamepad2, Globe,
  MessageCircle, MonitorPlay, Music2, Radio, type LucideIcon,
} from 'lucide-react'

const map: Record<string, LucideIcon> = {
  GitHub: CodeXml,
  Roblox: Gamepad2,
  Discord: MessageCircle,
  YouTube: MonitorPlay,
  Twitch: Radio,
  Instagram: Camera,
  X: AtSign,
  TikTok: Clapperboard,
  Spotify: Music2,
  SoundCloud: AudioLines,
  Bluesky: Cloud,
}

export function LinkIcon({ platform, className }: { platform: string; className?: string }) {
  const Icon = map[platform] ?? Globe
  return <Icon className={className} aria-hidden="true" />
}
