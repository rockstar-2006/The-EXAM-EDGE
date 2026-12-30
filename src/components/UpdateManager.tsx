import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sparkles, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
const CURRENT_APP_VERSION = '2.0.1';

interface UpdateInfo {
  version: string;
  url: string;
  mandatory?: boolean;
  releaseNotes?: string;
}

export default function UpdateManager() {
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const isNative = Capacitor.isNativePlatform();
    const isElectron = typeof window !== 'undefined' && Boolean((window as any).desktopSecurity);
    const forceCheck = typeof window !== 'undefined' && window.location.search.includes('checkUpdate=1');

    if (!isNative && !isElectron && !forceCheck) return;

    const checkUpdate = async () => {
      try {
        if (isNative) {
          CapacitorUpdater.notifyAppReady().catch(() => {});
        }
        const res = await axios.get<UpdateInfo>(`${API_URL}/system/check`, { timeout: 5000 });
        const data = res.data;
        if (!data?.version) return;

        const appliedVersion = localStorage.getItem('app_applied_version') || CURRENT_APP_VERSION;
        const dismissedVersion = sessionStorage.getItem('app_dismissed_version');

        if (data.version !== appliedVersion && data.version !== dismissedVersion) {
          setUpdateInfo(data);
          setOpen(true);
        }
      } catch {
        // Silent fail if offline
      }
    };

    checkUpdate();
  }, []);

  const handleUpdateNow = async () => {
    if (!updateInfo) return;
    setDownloading(true);
    try {
      if (Capacitor.isNativePlatform() && updateInfo.url?.endsWith('.zip')) {
        toast.info('Downloading update in background...');
        const bundle = await CapacitorUpdater.download({
          url: updateInfo.url,
          version: updateInfo.version,
        });
        localStorage.setItem('app_applied_version', updateInfo.version);
        toast.success('Update ready! Applying now...');
        await CapacitorUpdater.set(bundle);
      } else if (updateInfo.url) {
        window.open(updateInfo.url, '_blank');
        localStorage.setItem('app_applied_version', updateInfo.version);
        setOpen(false);
      }
    } catch (err: any) {
      console.error('Auto-update error:', err);
      toast.error('Could not auto-download bundle. Opening download link...');
      if (updateInfo.url) {
        window.open(updateInfo.url, '_blank');
      }
    } finally {
      setDownloading(false);
    }
  };

  if (!updateInfo) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && updateInfo.mandatory) return;
        if (!nextOpen) {
          sessionStorage.setItem('app_dismissed_version', updateInfo.version);
        }
        setOpen(nextOpen);
      }}
    >
      <DialogContent className="max-w-sm rounded-3xl p-6 space-y-4">
        <DialogHeader className="space-y-2">
          <div className="flex items-center justify-between">
            <Badge className="bg-indigo-100 text-indigo-700 border-indigo-200 text-[10px] font-black uppercase">
              <Sparkles className="w-3 h-3 mr-1" /> Update Available
            </Badge>
            <span className="text-xs font-mono font-bold text-muted-foreground">v{updateInfo.version}</span>
          </div>
          <DialogTitle className="text-xl font-black text-foreground">
            New App Update Ready
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground font-medium leading-relaxed">
            {updateInfo.releaseNotes || 'A new version with improvements and bug fixes is available.'}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex gap-2 sm:justify-end">
          {!updateInfo.mandatory && (
            <Button
              type="button"
              variant="outline"
              disabled={downloading}
              onClick={() => {
                sessionStorage.setItem('app_dismissed_version', updateInfo.version);
                setOpen(false);
              }}
              className="rounded-xl text-xs font-bold"
            >
              Later
            </Button>
          )}
          <Button
            type="button"
            disabled={downloading}
            onClick={handleUpdateNow}
            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black gap-1.5"
          >
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>{downloading ? 'Updating...' : 'Update Now'}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
