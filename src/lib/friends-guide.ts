export const fixes = [
  {
    label: 'Different servers', title: 'Compare both full State IDs first',
    steps: ['Read the State label on each Global Map, including the region. Two similar names can lead to different servers.',
      'If the IDs differ, decide who can afford to leave. Check that both players can enter the destination before anyone surrenders.',
      'After the move, check both labels again and send a new invitation. If they already match, stay put and try inviting by UID.'],
    href:'#state', action:'Compare the two IDs'
  },
  {
    label:'Friend missing', title:'Check whether your friend is in the game',
    steps:['Ask them to load into the agreed State and return to the Global Map. Seeing a person online in Steam alone tells you little about their current State.',
      'Reopen Party → Steam Friends. If the list is still empty, ask the friend to copy their player UID from the game menu.',
      'Switch to the Party tab, search by UID and verify the returned name before inviting.'],
    href:'#uid', action:'Find the UID field'
  },
  {
    label:'No invitation', title:'Send a fresh invite while both players are ready',
    steps:['Have both players return to the Global Map and check their current party lists. Choose one person to send the invite.',
      'Ask the other player to watch for a party request in game. Check that the name matches before accepting.',
      'If no prompt appears, try the other invitation method. Check the roster before retrying. The friend may already be in the party.'],
    href:'#joined', action:'Check a successful invite'
  },
  {
    label:'Party full', title:'Count the leader as one of the three',
    steps:['Open Party Management and check the names already on the list.',
      'With two names, there is room for one more. With three, someone must leave before another player can join.',
      'For four friends, form two duos if you want everyone to play. Separate groups may enter different sessions.'],
    href:'#size', action:'Compare group sizes'
  },
  {
    label:'Invite disabled', title:'Move the party setup back to the Global Map',
    steps:['Finish the introduction and choose a State if the Party entry is grey in prison.',
      'If someone is in an activity, wait for them to leave it normally. Regroup on the map before reopening Party.',
      'Ask the current leader to invite. Check for an existing party, a full roster or a restriction shown by the game.'],
    href:'#invite', action:'Retry the invitation'
  },
  {
    label:'State unavailable', title:'Check access before leaving your State',
    steps:['Compare the region in State Selection and search the exact ID. A website timer cannot tell you whether a slot is free.',
      'Check the entry rules on both accounts. One player may qualify for a restricted State while a new account does not.',
      'Wait for access or agree on another eligible State. If changing would cost too much, plan a fresh start after the reset.'],
    href:'/guides/server-lifetime-and-wipe/', action:'Check the reset rules'
  },
  {
    label:'City entry blocked', title:'Check the mode and the last player to respond',
    steps:['Return every member to the Global Map. Ask whether anyone is still in a location or playing a different role.',
      'If Solo and Mixed appear, choose Mixed for the group. Have the leader start one location request.',
      'Each member should check for the entry prompt. A missed entry request can leave a complete party waiting.'],
    href:'#city', action:'Walk through city entry'
  },
  {
    label:'Can’t see a teammate', title:'Check the roster, then the location',
    steps:['Read the name and location shown for each member. If a name is missing, finish the party invite first.',
      'If someone entered separately, agree on a safe point to leave. Regroup on the Global Map and use one shared entry request.',
      'Once inside, compare a named landmark and check the party indicators. Being in the same State alone cannot guarantee a shared city session.'],
    href:'#run', action:'Plan a meeting point'
  },
  {
    label:'Stuck loading', title:'Separate a connection problem from a party problem',
    steps:['Check whether one player is stuck or the whole group is affected. Note the exact error and time.',
      'Check official maintenance notices and ensure everyone has updated the game. After reconnecting, verify the State and party list.',
      'If the error repeats, record the mode, location and error code for support. Avoid surrendering as a loading fix.'],
    href:'/troubleshooting/', action:'Troubleshoot the connection'
  },
  {
    label:'UID not found', title:'Use the player’s full in-game number',
    steps:['Ask the person joining to open their own menu and copy the UID beneath their name. Paste only the digits in Party search.',
      'A short number may be a State code. The illustrated search rejects inputs shorter than eight digits. Never pad a short code with zeroes.',
      'If a complete UID still fails, verify the State, then try Steam Friends or have the other player send a new invitation.'],
    href:'#uid', action:'See the ID error'
  }
];

export const questions = [
  ['Can you play ROB RUN with friends?', 'Yes. Pick one State, make an in-game party and accept the same location request. You can start together without buying a base or a vehicle.'],
  ['How many friends can I invite?', 'A full party has three players. If you start alone, you can invite two friends. One friend is enough for a duo.'],
  ['Do we need the same server?', 'Yes. A State is a server. Compare the region and number even when the city or State name looks identical.'],
  ['Where do I find my State ID?', 'Open the Global Map and look at the upper left. Read the full code next to State. You can also check the server label in Settings.'],
  ['Where is my player UID?', 'Press Esc and look under your character name. Share the number privately with the person sending the invite. The State number belongs in server selection.'],
  ['Can I invite someone outside my Steam friends list?', 'Yes. Use the Party tab in Party Management. Search for their player UID and check the name that comes back.'],
  ['Can four people play together?', 'Four players can choose the same State, but a single party has only three places. Two separate duos cannot count on meeting in the same city instance.'],
  ['Will I lose progress if I change servers?', 'Voluntary surrender confiscates belongings in the current State. Read the confirmation before committing. If you want to keep playing with those possessions, cancel and discuss a different plan.'],
  ['Why can’t I see my friend in Looty Bay?', 'Compare your party lists. If you entered separately, leave normally when ready and start the next visit as a group from the Global Map.'],
  ['Can a party enter Solo mode?', 'The December 10 test excludes parties from Solo. Pick Mixed if the choice appears. The test can change with a later update.'],
  ['Can I join a friend who already started?', 'Yes, if you can enter their State. Ask them to send the full code before you select yours. If they are already in the city, arrange to meet on the map for the next entry.'],
  ['Does a Clan replace a Party?', 'A Clan helps a larger group stay organized. You still need a party for a shared entry request, and joining a clan does not add a fourth party slot.']
];
