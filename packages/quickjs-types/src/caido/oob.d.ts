declare module "caido:utils" {
  /**
   * An OOB session.
   * @category OOB
   */
  export type OOBSession = {
    /**
     * The hostname that receives the interactions.
     */
    readonly hostname: string;
    /**
     * The date the session was created.
     */
    readonly createdAt: Date;
  };

  /**
   * The protocol of an {@link OOBInteraction}.
   * @category OOB
   */
  export type OOBInteractionProtocol =
    | "dns"
    | "ftp"
    | "http"
    | "https"
    | "ldap"
    | "responder"
    | "smb"
    | "smtp";

  /**
   * Protocol specific details of an {@link OOBInteraction}.
   * @category OOB
   */
  export type OOBInteractionMetadata =
    | { kind: "dns"; queryType: string }
    | { kind: "smtp"; from: string };

  /**
   * A saved immutable OOB interaction.
   * @category OOB
   */
  export type OOBInteraction = {
    /**
     * The ID of the interaction.
     */
    readonly id: ID;
    /**
     * The protocol of the interaction.
     */
    readonly protocol: OOBInteractionProtocol;
    /**
     * The full subdomain that received the interaction.
     */
    readonly fullId: string;
    /**
     * The address the interaction came from.
     */
    readonly remoteAddress: string;
    /**
     * Protocol specific details, if any.
     */
    readonly metadata: OOBInteractionMetadata | undefined;
    /**
     * The raw request of the interaction.
     */
    readonly rawRequest: string;
    /**
     * The raw response of the interaction, if any.
     */
    readonly rawResponse: string | undefined;
    /**
     * The date the interaction was received.
     */
    readonly timestamp: Date;
  };

  /**
   * An item in a connection of OOB interactions.
   * @category OOB
   */
  export type OOBInteractionsConnectionItem = {
    cursor: Cursor;
    interaction: OOBInteraction;
  };

  /**
   * A connection of OOB interactions.
   * @category OOB
   */
  export type OOBInteractionsConnection = {
    pageInfo: PageInfo;
    items: Array<OOBInteractionsConnectionItem>;
  };

  /**
   * Query builder to fetch OOB interactions.
   * @category OOB
   */
  export type OOBInteractionsQuery = {
    /**
     * Interactions after a given cursor.
     * @param cursor {@link Cursor} of the interaction
     */
    after(cursor: Cursor): OOBInteractionsQuery;

    /**
     * Interactions before a given cursor.
     * @param cursor {@link Cursor} of the interaction
     */
    before(cursor: Cursor): OOBInteractionsQuery;

    /**
     * First n interactions.
     * @param n Number of interactions to return
     */
    first(n: number): OOBInteractionsQuery;

    /**
     * Last n interactions.
     * @param n Number of interactions to return
     */
    last(n: number): OOBInteractionsQuery;

    /**
     * Execute the query.
     *
     * @throws {Error} If a query parameter is invalid or the query cannot be executed.
     */
    execute(): Promise<OOBInteractionsConnection>;
  };

  /**
   * The SDK for the OOB service.
   * @category OOB
   */
  export type OOBSDK = {
    /**
     * Get the current {@link OOBSession}.
     *
     * Sessions are created by the user in Caido; a plugin cannot create one.
     *
     * @returns The session, or `undefined` if the user has not created one yet.
     * @throws {Error} If the session cannot be read.
     *
     * @example
     * ```js
     * const session = await sdk.oob.getSession();
     * if (session !== undefined) {
     *   sdk.console.log(session.hostname);
     * }
     * ```
     */
    getSession(): Promise<OOBSession | undefined>;
    /**
     * Query the OOB interactions of the current project.
     *
     * @example
     * ```js
     * const page = await sdk.oob.queryInteractions().first(50).execute();
     * for (const { interaction } of page.items) {
     *   sdk.console.log(interaction.fullId);
     * }
     * ```
     */
    queryInteractions(): OOBInteractionsQuery;
  };
}
