import type { WhistleApi } from '../api/WhistleApi';
import type { Friend, FriendChange, FriendRequest, Invite } from '../domain/types';
import type { Clock } from './clock';
import { actionError, confirmed, type ActionError } from './confirmed';
import { Store } from './Store';

export type FriendsState = {
  /** false until a list has arrived. An empty list then really means "no friends". */
  loaded: boolean;
  connected: boolean;
  friends: Friend[];
  requests: FriendRequest[];
};

type Deps = { api: WhistleApi; clock: Clock; newId: () => string };

export class FriendsController extends Store<FriendsState> {
  constructor(private readonly deps: Deps) {
    super({ loaded: false, connected: true, friends: [], requests: [] });
  }

  async refresh(): Promise<void> {
    try {
      const { api } = this.deps;
      const [friends, requests] = await Promise.all([api.getFriends(), api.getFriendRequests()]);
      this.set({
        loaded: true,
        connected: true,
        friends,
        requests: requests.filter((request) => request.status === 'pending'),
      });
    } catch (error) {
      actionError(error);
      this.set({ ...this.getState(), connected: false });
    }
  }

  async invite(): Promise<Invite | ActionError> {
    try {
      // The code is shown once and never repeated, so a lost reply needs a new invite.
      return await this.deps.api.createInvite(this.deps.newId());
    } catch (error) {
      return actionError(error);
    }
  }

  request = (code: string) => this.act((key) => this.deps.api.requestFriend(code, key));
  requestByPhone = (phone: string) => this.act((key) => this.deps.api.requestFriendByPhone(phone, key));
  decide = (id: string, decision: 'accept' | 'decline') =>
    this.act((key) => this.deps.api.decideRequest(id, decision, key));
  change = (id: string, change: FriendChange) => this.act((key) => this.deps.api.changeFriend(id, change, key));
  remove = (id: string) => this.act((key) => this.deps.api.deleteFriend(id, key));

  /** null means done. Either way the list shows what the backend says now. */
  private async act(write: (key: string) => Promise<void>): Promise<ActionError | null> {
    let result: ActionError | null = null;
    try {
      await confirmed(this.deps, write);
    } catch (error) {
      result = actionError(error);
    }
    await this.refresh();
    return result;
  }
}
