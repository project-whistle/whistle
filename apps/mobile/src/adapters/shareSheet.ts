import { Share } from 'react-native';
import type { ShareAdapter } from './types';

/** The phone's own share sheet. The person picks the app and the receiver, and sends it there. */
export const shareSheet: ShareAdapter = async (message) =>
  (await Share.share({ message })).action === Share.sharedAction;
