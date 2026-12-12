"use client";
import { useAuth } from '@/redux/selectors/auth/authSelector';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getLoginPath } from '@/lib/authSessionUtils';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
    const { token, user, sessionInitialized } = useAuth();
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        if (sessionInitialized && !token) {
            router.replace(getLoginPath(user?.user_type, pathname));
        }
    }, [sessionInitialized, token, user?.user_type, router, pathname]);

    if (!sessionInitialized) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0b141a]" role="status" aria-live="polite">
                <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                    <span className="h-5 w-5 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
                    Restoring your session…
                </div>
            </div>
        );
    }
    if (!token) return null;

    return <>{children}</>;
};

export default ProtectedRoute;
