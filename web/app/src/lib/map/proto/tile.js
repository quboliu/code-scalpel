/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars*/
import * as $protobuf from "protobufjs/minimal";

// Common aliases
const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;

// Exported root namespace
const $root = $protobuf.roots["default"] || ($protobuf.roots["default"] = {});

export const codescalpel = $root.codescalpel = (() => {

    /**
     * Namespace codescalpel.
     * @exports codescalpel
     * @namespace
     */
    const codescalpel = {};

    codescalpel.map = (function() {

        /**
         * Namespace map.
         * @memberof codescalpel
         * @namespace
         */
        const map = {};

        map.v1 = (function() {

            /**
             * Namespace v1.
             * @memberof codescalpel.map
             * @namespace
             */
            const v1 = {};

            v1.GridParams = (function() {

                /**
                 * Properties of a GridParams.
                 * @memberof codescalpel.map.v1
                 * @interface IGridParams
                 * @property {number|null} [originX] GridParams originX
                 * @property {number|null} [originY] GridParams originY
                 * @property {number|null} [cellSize] GridParams cellSize
                 * @property {number|null} [cols] GridParams cols
                 * @property {number|null} [rows] GridParams rows
                 */

                /**
                 * Constructs a new GridParams.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a GridParams.
                 * @implements IGridParams
                 * @constructor
                 * @param {codescalpel.map.v1.IGridParams=} [properties] Properties to set
                 */
                function GridParams(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * GridParams originX.
                 * @member {number} originX
                 * @memberof codescalpel.map.v1.GridParams
                 * @instance
                 */
                GridParams.prototype.originX = 0;

                /**
                 * GridParams originY.
                 * @member {number} originY
                 * @memberof codescalpel.map.v1.GridParams
                 * @instance
                 */
                GridParams.prototype.originY = 0;

                /**
                 * GridParams cellSize.
                 * @member {number} cellSize
                 * @memberof codescalpel.map.v1.GridParams
                 * @instance
                 */
                GridParams.prototype.cellSize = 0;

                /**
                 * GridParams cols.
                 * @member {number} cols
                 * @memberof codescalpel.map.v1.GridParams
                 * @instance
                 */
                GridParams.prototype.cols = 0;

                /**
                 * GridParams rows.
                 * @member {number} rows
                 * @memberof codescalpel.map.v1.GridParams
                 * @instance
                 */
                GridParams.prototype.rows = 0;

                /**
                 * Creates a new GridParams instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {codescalpel.map.v1.IGridParams=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.GridParams} GridParams instance
                 */
                GridParams.create = function create(properties) {
                    return new GridParams(properties);
                };

                /**
                 * Encodes the specified GridParams message. Does not implicitly {@link codescalpel.map.v1.GridParams.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {codescalpel.map.v1.IGridParams} message GridParams message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                GridParams.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.originX != null && Object.hasOwnProperty.call(message, "originX"))
                        writer.uint32(/* id 1, wireType 1 =*/9).double(message.originX);
                    if (message.originY != null && Object.hasOwnProperty.call(message, "originY"))
                        writer.uint32(/* id 2, wireType 1 =*/17).double(message.originY);
                    if (message.cellSize != null && Object.hasOwnProperty.call(message, "cellSize"))
                        writer.uint32(/* id 3, wireType 1 =*/25).double(message.cellSize);
                    if (message.cols != null && Object.hasOwnProperty.call(message, "cols"))
                        writer.uint32(/* id 4, wireType 0 =*/32).int32(message.cols);
                    if (message.rows != null && Object.hasOwnProperty.call(message, "rows"))
                        writer.uint32(/* id 5, wireType 0 =*/40).int32(message.rows);
                    return writer;
                };

                /**
                 * Encodes the specified GridParams message, length delimited. Does not implicitly {@link codescalpel.map.v1.GridParams.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {codescalpel.map.v1.IGridParams} message GridParams message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                GridParams.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a GridParams message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.GridParams} GridParams
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                GridParams.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.GridParams();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.originX = reader.double();
                                break;
                            }
                        case 2: {
                                message.originY = reader.double();
                                break;
                            }
                        case 3: {
                                message.cellSize = reader.double();
                                break;
                            }
                        case 4: {
                                message.cols = reader.int32();
                                break;
                            }
                        case 5: {
                                message.rows = reader.int32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a GridParams message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.GridParams} GridParams
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                GridParams.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a GridParams message.
                 * @function verify
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                GridParams.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.originX != null && Object.hasOwnProperty.call(message, "originX"))
                        if (typeof message.originX !== "number")
                            return "originX: number expected";
                    if (message.originY != null && Object.hasOwnProperty.call(message, "originY"))
                        if (typeof message.originY !== "number")
                            return "originY: number expected";
                    if (message.cellSize != null && Object.hasOwnProperty.call(message, "cellSize"))
                        if (typeof message.cellSize !== "number")
                            return "cellSize: number expected";
                    if (message.cols != null && Object.hasOwnProperty.call(message, "cols"))
                        if (!$util.isInteger(message.cols))
                            return "cols: integer expected";
                    if (message.rows != null && Object.hasOwnProperty.call(message, "rows"))
                        if (!$util.isInteger(message.rows))
                            return "rows: integer expected";
                    return null;
                };

                /**
                 * Creates a GridParams message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.GridParams} GridParams
                 */
                GridParams.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.GridParams)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.GridParams: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.GridParams();
                    if (object.originX != null)
                        message.originX = Number(object.originX);
                    if (object.originY != null)
                        message.originY = Number(object.originY);
                    if (object.cellSize != null)
                        message.cellSize = Number(object.cellSize);
                    if (object.cols != null)
                        message.cols = object.cols | 0;
                    if (object.rows != null)
                        message.rows = object.rows | 0;
                    return message;
                };

                /**
                 * Creates a plain object from a GridParams message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {codescalpel.map.v1.GridParams} message GridParams
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                GridParams.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.originX = 0;
                        object.originY = 0;
                        object.cellSize = 0;
                        object.cols = 0;
                        object.rows = 0;
                    }
                    if (message.originX != null && Object.hasOwnProperty.call(message, "originX"))
                        object.originX = options.json && !isFinite(message.originX) ? String(message.originX) : message.originX;
                    if (message.originY != null && Object.hasOwnProperty.call(message, "originY"))
                        object.originY = options.json && !isFinite(message.originY) ? String(message.originY) : message.originY;
                    if (message.cellSize != null && Object.hasOwnProperty.call(message, "cellSize"))
                        object.cellSize = options.json && !isFinite(message.cellSize) ? String(message.cellSize) : message.cellSize;
                    if (message.cols != null && Object.hasOwnProperty.call(message, "cols"))
                        object.cols = message.cols;
                    if (message.rows != null && Object.hasOwnProperty.call(message, "rows"))
                        object.rows = message.rows;
                    return object;
                };

                /**
                 * Converts this GridParams to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.GridParams
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                GridParams.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for GridParams
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.GridParams
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                GridParams.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.GridParams";
                };

                return GridParams;
            })();

            v1.WorldBounds = (function() {

                /**
                 * Properties of a WorldBounds.
                 * @memberof codescalpel.map.v1
                 * @interface IWorldBounds
                 * @property {number|null} [minX] WorldBounds minX
                 * @property {number|null} [minY] WorldBounds minY
                 * @property {number|null} [maxX] WorldBounds maxX
                 * @property {number|null} [maxY] WorldBounds maxY
                 */

                /**
                 * Constructs a new WorldBounds.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a WorldBounds.
                 * @implements IWorldBounds
                 * @constructor
                 * @param {codescalpel.map.v1.IWorldBounds=} [properties] Properties to set
                 */
                function WorldBounds(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * WorldBounds minX.
                 * @member {number} minX
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @instance
                 */
                WorldBounds.prototype.minX = 0;

                /**
                 * WorldBounds minY.
                 * @member {number} minY
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @instance
                 */
                WorldBounds.prototype.minY = 0;

                /**
                 * WorldBounds maxX.
                 * @member {number} maxX
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @instance
                 */
                WorldBounds.prototype.maxX = 0;

                /**
                 * WorldBounds maxY.
                 * @member {number} maxY
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @instance
                 */
                WorldBounds.prototype.maxY = 0;

                /**
                 * Creates a new WorldBounds instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {codescalpel.map.v1.IWorldBounds=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.WorldBounds} WorldBounds instance
                 */
                WorldBounds.create = function create(properties) {
                    return new WorldBounds(properties);
                };

                /**
                 * Encodes the specified WorldBounds message. Does not implicitly {@link codescalpel.map.v1.WorldBounds.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {codescalpel.map.v1.IWorldBounds} message WorldBounds message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                WorldBounds.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.minX != null && Object.hasOwnProperty.call(message, "minX"))
                        writer.uint32(/* id 1, wireType 1 =*/9).double(message.minX);
                    if (message.minY != null && Object.hasOwnProperty.call(message, "minY"))
                        writer.uint32(/* id 2, wireType 1 =*/17).double(message.minY);
                    if (message.maxX != null && Object.hasOwnProperty.call(message, "maxX"))
                        writer.uint32(/* id 3, wireType 1 =*/25).double(message.maxX);
                    if (message.maxY != null && Object.hasOwnProperty.call(message, "maxY"))
                        writer.uint32(/* id 4, wireType 1 =*/33).double(message.maxY);
                    return writer;
                };

                /**
                 * Encodes the specified WorldBounds message, length delimited. Does not implicitly {@link codescalpel.map.v1.WorldBounds.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {codescalpel.map.v1.IWorldBounds} message WorldBounds message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                WorldBounds.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a WorldBounds message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.WorldBounds} WorldBounds
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                WorldBounds.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.WorldBounds();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.minX = reader.double();
                                break;
                            }
                        case 2: {
                                message.minY = reader.double();
                                break;
                            }
                        case 3: {
                                message.maxX = reader.double();
                                break;
                            }
                        case 4: {
                                message.maxY = reader.double();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a WorldBounds message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.WorldBounds} WorldBounds
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                WorldBounds.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a WorldBounds message.
                 * @function verify
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                WorldBounds.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.minX != null && Object.hasOwnProperty.call(message, "minX"))
                        if (typeof message.minX !== "number")
                            return "minX: number expected";
                    if (message.minY != null && Object.hasOwnProperty.call(message, "minY"))
                        if (typeof message.minY !== "number")
                            return "minY: number expected";
                    if (message.maxX != null && Object.hasOwnProperty.call(message, "maxX"))
                        if (typeof message.maxX !== "number")
                            return "maxX: number expected";
                    if (message.maxY != null && Object.hasOwnProperty.call(message, "maxY"))
                        if (typeof message.maxY !== "number")
                            return "maxY: number expected";
                    return null;
                };

                /**
                 * Creates a WorldBounds message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.WorldBounds} WorldBounds
                 */
                WorldBounds.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.WorldBounds)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.WorldBounds: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.WorldBounds();
                    if (object.minX != null)
                        message.minX = Number(object.minX);
                    if (object.minY != null)
                        message.minY = Number(object.minY);
                    if (object.maxX != null)
                        message.maxX = Number(object.maxX);
                    if (object.maxY != null)
                        message.maxY = Number(object.maxY);
                    return message;
                };

                /**
                 * Creates a plain object from a WorldBounds message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {codescalpel.map.v1.WorldBounds} message WorldBounds
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                WorldBounds.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.minX = 0;
                        object.minY = 0;
                        object.maxX = 0;
                        object.maxY = 0;
                    }
                    if (message.minX != null && Object.hasOwnProperty.call(message, "minX"))
                        object.minX = options.json && !isFinite(message.minX) ? String(message.minX) : message.minX;
                    if (message.minY != null && Object.hasOwnProperty.call(message, "minY"))
                        object.minY = options.json && !isFinite(message.minY) ? String(message.minY) : message.minY;
                    if (message.maxX != null && Object.hasOwnProperty.call(message, "maxX"))
                        object.maxX = options.json && !isFinite(message.maxX) ? String(message.maxX) : message.maxX;
                    if (message.maxY != null && Object.hasOwnProperty.call(message, "maxY"))
                        object.maxY = options.json && !isFinite(message.maxY) ? String(message.maxY) : message.maxY;
                    return object;
                };

                /**
                 * Converts this WorldBounds to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                WorldBounds.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for WorldBounds
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.WorldBounds
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                WorldBounds.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.WorldBounds";
                };

                return WorldBounds;
            })();

            v1.LodThresholds = (function() {

                /**
                 * Properties of a LodThresholds.
                 * @memberof codescalpel.map.v1
                 * @interface ILodThresholds
                 * @property {number|null} [z1MaxPx] LodThresholds z1MaxPx
                 * @property {number|null} [z2MinPx] LodThresholds z2MinPx
                 * @property {number|null} [z2MaxPx] LodThresholds z2MaxPx
                 */

                /**
                 * Constructs a new LodThresholds.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a LodThresholds.
                 * @implements ILodThresholds
                 * @constructor
                 * @param {codescalpel.map.v1.ILodThresholds=} [properties] Properties to set
                 */
                function LodThresholds(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * LodThresholds z1MaxPx.
                 * @member {number} z1MaxPx
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @instance
                 */
                LodThresholds.prototype.z1MaxPx = 0;

                /**
                 * LodThresholds z2MinPx.
                 * @member {number} z2MinPx
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @instance
                 */
                LodThresholds.prototype.z2MinPx = 0;

                /**
                 * LodThresholds z2MaxPx.
                 * @member {number} z2MaxPx
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @instance
                 */
                LodThresholds.prototype.z2MaxPx = 0;

                /**
                 * Creates a new LodThresholds instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {codescalpel.map.v1.ILodThresholds=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.LodThresholds} LodThresholds instance
                 */
                LodThresholds.create = function create(properties) {
                    return new LodThresholds(properties);
                };

                /**
                 * Encodes the specified LodThresholds message. Does not implicitly {@link codescalpel.map.v1.LodThresholds.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {codescalpel.map.v1.ILodThresholds} message LodThresholds message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                LodThresholds.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.z1MaxPx != null && Object.hasOwnProperty.call(message, "z1MaxPx"))
                        writer.uint32(/* id 1, wireType 1 =*/9).double(message.z1MaxPx);
                    if (message.z2MinPx != null && Object.hasOwnProperty.call(message, "z2MinPx"))
                        writer.uint32(/* id 2, wireType 1 =*/17).double(message.z2MinPx);
                    if (message.z2MaxPx != null && Object.hasOwnProperty.call(message, "z2MaxPx"))
                        writer.uint32(/* id 3, wireType 1 =*/25).double(message.z2MaxPx);
                    return writer;
                };

                /**
                 * Encodes the specified LodThresholds message, length delimited. Does not implicitly {@link codescalpel.map.v1.LodThresholds.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {codescalpel.map.v1.ILodThresholds} message LodThresholds message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                LodThresholds.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a LodThresholds message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.LodThresholds} LodThresholds
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                LodThresholds.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.LodThresholds();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.z1MaxPx = reader.double();
                                break;
                            }
                        case 2: {
                                message.z2MinPx = reader.double();
                                break;
                            }
                        case 3: {
                                message.z2MaxPx = reader.double();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a LodThresholds message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.LodThresholds} LodThresholds
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                LodThresholds.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a LodThresholds message.
                 * @function verify
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                LodThresholds.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.z1MaxPx != null && Object.hasOwnProperty.call(message, "z1MaxPx"))
                        if (typeof message.z1MaxPx !== "number")
                            return "z1MaxPx: number expected";
                    if (message.z2MinPx != null && Object.hasOwnProperty.call(message, "z2MinPx"))
                        if (typeof message.z2MinPx !== "number")
                            return "z2MinPx: number expected";
                    if (message.z2MaxPx != null && Object.hasOwnProperty.call(message, "z2MaxPx"))
                        if (typeof message.z2MaxPx !== "number")
                            return "z2MaxPx: number expected";
                    return null;
                };

                /**
                 * Creates a LodThresholds message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.LodThresholds} LodThresholds
                 */
                LodThresholds.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.LodThresholds)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.LodThresholds: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.LodThresholds();
                    if (object.z1MaxPx != null)
                        message.z1MaxPx = Number(object.z1MaxPx);
                    if (object.z2MinPx != null)
                        message.z2MinPx = Number(object.z2MinPx);
                    if (object.z2MaxPx != null)
                        message.z2MaxPx = Number(object.z2MaxPx);
                    return message;
                };

                /**
                 * Creates a plain object from a LodThresholds message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {codescalpel.map.v1.LodThresholds} message LodThresholds
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                LodThresholds.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.z1MaxPx = 0;
                        object.z2MinPx = 0;
                        object.z2MaxPx = 0;
                    }
                    if (message.z1MaxPx != null && Object.hasOwnProperty.call(message, "z1MaxPx"))
                        object.z1MaxPx = options.json && !isFinite(message.z1MaxPx) ? String(message.z1MaxPx) : message.z1MaxPx;
                    if (message.z2MinPx != null && Object.hasOwnProperty.call(message, "z2MinPx"))
                        object.z2MinPx = options.json && !isFinite(message.z2MinPx) ? String(message.z2MinPx) : message.z2MinPx;
                    if (message.z2MaxPx != null && Object.hasOwnProperty.call(message, "z2MaxPx"))
                        object.z2MaxPx = options.json && !isFinite(message.z2MaxPx) ? String(message.z2MaxPx) : message.z2MaxPx;
                    return object;
                };

                /**
                 * Converts this LodThresholds to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                LodThresholds.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for LodThresholds
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.LodThresholds
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                LodThresholds.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.LodThresholds";
                };

                return LodThresholds;
            })();

            v1.EdgeColumns = (function() {

                /**
                 * Properties of an EdgeColumns.
                 * @memberof codescalpel.map.v1
                 * @interface IEdgeColumns
                 * @property {Array.<number>|null} [points] EdgeColumns points
                 * @property {Array.<number>|null} [offset] EdgeColumns offset
                 * @property {Array.<number>|null} [sourcePortX] EdgeColumns sourcePortX
                 * @property {Array.<number>|null} [sourcePortY] EdgeColumns sourcePortY
                 * @property {Array.<number>|null} [targetPortX] EdgeColumns targetPortX
                 * @property {Array.<number>|null} [targetPortY] EdgeColumns targetPortY
                 * @property {Array.<number>|null} [arrow] EdgeColumns arrow
                 * @property {Array.<string>|null} [semanticClass] EdgeColumns semanticClass
                 * @property {Array.<number>|null} [weight] EdgeColumns weight
                 * @property {Array.<number>|null} [cornerRadius] EdgeColumns cornerRadius
                 * @property {Array.<boolean>|null} [crossCommunity] EdgeColumns crossCommunity
                 * @property {Array.<string>|null} [communityA] EdgeColumns communityA
                 * @property {Array.<string>|null} [communityB] EdgeColumns communityB
                 * @property {Array.<string>|null} [sourceId] EdgeColumns sourceId
                 * @property {Array.<string>|null} [targetId] EdgeColumns targetId
                 */

                /**
                 * Constructs a new EdgeColumns.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents an EdgeColumns.
                 * @implements IEdgeColumns
                 * @constructor
                 * @param {codescalpel.map.v1.IEdgeColumns=} [properties] Properties to set
                 */
                function EdgeColumns(properties) {
                    this.points = [];
                    this.offset = [];
                    this.sourcePortX = [];
                    this.sourcePortY = [];
                    this.targetPortX = [];
                    this.targetPortY = [];
                    this.arrow = [];
                    this.semanticClass = [];
                    this.weight = [];
                    this.cornerRadius = [];
                    this.crossCommunity = [];
                    this.communityA = [];
                    this.communityB = [];
                    this.sourceId = [];
                    this.targetId = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * EdgeColumns points.
                 * @member {Array.<number>} points
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.points = $util.emptyArray;

                /**
                 * EdgeColumns offset.
                 * @member {Array.<number>} offset
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.offset = $util.emptyArray;

                /**
                 * EdgeColumns sourcePortX.
                 * @member {Array.<number>} sourcePortX
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.sourcePortX = $util.emptyArray;

                /**
                 * EdgeColumns sourcePortY.
                 * @member {Array.<number>} sourcePortY
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.sourcePortY = $util.emptyArray;

                /**
                 * EdgeColumns targetPortX.
                 * @member {Array.<number>} targetPortX
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.targetPortX = $util.emptyArray;

                /**
                 * EdgeColumns targetPortY.
                 * @member {Array.<number>} targetPortY
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.targetPortY = $util.emptyArray;

                /**
                 * EdgeColumns arrow.
                 * @member {Array.<number>} arrow
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.arrow = $util.emptyArray;

                /**
                 * EdgeColumns semanticClass.
                 * @member {Array.<string>} semanticClass
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.semanticClass = $util.emptyArray;

                /**
                 * EdgeColumns weight.
                 * @member {Array.<number>} weight
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.weight = $util.emptyArray;

                /**
                 * EdgeColumns cornerRadius.
                 * @member {Array.<number>} cornerRadius
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.cornerRadius = $util.emptyArray;

                /**
                 * EdgeColumns crossCommunity.
                 * @member {Array.<boolean>} crossCommunity
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.crossCommunity = $util.emptyArray;

                /**
                 * EdgeColumns communityA.
                 * @member {Array.<string>} communityA
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.communityA = $util.emptyArray;

                /**
                 * EdgeColumns communityB.
                 * @member {Array.<string>} communityB
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.communityB = $util.emptyArray;

                /**
                 * EdgeColumns sourceId.
                 * @member {Array.<string>} sourceId
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.sourceId = $util.emptyArray;

                /**
                 * EdgeColumns targetId.
                 * @member {Array.<string>} targetId
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 */
                EdgeColumns.prototype.targetId = $util.emptyArray;

                /**
                 * Creates a new EdgeColumns instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {codescalpel.map.v1.IEdgeColumns=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.EdgeColumns} EdgeColumns instance
                 */
                EdgeColumns.create = function create(properties) {
                    return new EdgeColumns(properties);
                };

                /**
                 * Encodes the specified EdgeColumns message. Does not implicitly {@link codescalpel.map.v1.EdgeColumns.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {codescalpel.map.v1.IEdgeColumns} message EdgeColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                EdgeColumns.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.points != null && message.points.length) {
                        writer.uint32(/* id 1, wireType 2 =*/10).fork();
                        for (let i = 0; i < message.points.length; ++i)
                            writer.double(message.points[i]);
                        writer.ldelim();
                    }
                    if (message.offset != null && message.offset.length) {
                        writer.uint32(/* id 2, wireType 2 =*/18).fork();
                        for (let i = 0; i < message.offset.length; ++i)
                            writer.int32(message.offset[i]);
                        writer.ldelim();
                    }
                    if (message.sourcePortX != null && message.sourcePortX.length) {
                        writer.uint32(/* id 3, wireType 2 =*/26).fork();
                        for (let i = 0; i < message.sourcePortX.length; ++i)
                            writer.double(message.sourcePortX[i]);
                        writer.ldelim();
                    }
                    if (message.sourcePortY != null && message.sourcePortY.length) {
                        writer.uint32(/* id 4, wireType 2 =*/34).fork();
                        for (let i = 0; i < message.sourcePortY.length; ++i)
                            writer.double(message.sourcePortY[i]);
                        writer.ldelim();
                    }
                    if (message.targetPortX != null && message.targetPortX.length) {
                        writer.uint32(/* id 5, wireType 2 =*/42).fork();
                        for (let i = 0; i < message.targetPortX.length; ++i)
                            writer.double(message.targetPortX[i]);
                        writer.ldelim();
                    }
                    if (message.targetPortY != null && message.targetPortY.length) {
                        writer.uint32(/* id 6, wireType 2 =*/50).fork();
                        for (let i = 0; i < message.targetPortY.length; ++i)
                            writer.double(message.targetPortY[i]);
                        writer.ldelim();
                    }
                    if (message.arrow != null && message.arrow.length) {
                        writer.uint32(/* id 7, wireType 2 =*/58).fork();
                        for (let i = 0; i < message.arrow.length; ++i)
                            writer.int32(message.arrow[i]);
                        writer.ldelim();
                    }
                    if (message.semanticClass != null && message.semanticClass.length)
                        for (let i = 0; i < message.semanticClass.length; ++i)
                            writer.uint32(/* id 8, wireType 2 =*/66).string(message.semanticClass[i]);
                    if (message.weight != null && message.weight.length) {
                        writer.uint32(/* id 9, wireType 2 =*/74).fork();
                        for (let i = 0; i < message.weight.length; ++i)
                            writer.int32(message.weight[i]);
                        writer.ldelim();
                    }
                    if (message.cornerRadius != null && message.cornerRadius.length) {
                        writer.uint32(/* id 10, wireType 2 =*/82).fork();
                        for (let i = 0; i < message.cornerRadius.length; ++i)
                            writer.double(message.cornerRadius[i]);
                        writer.ldelim();
                    }
                    if (message.crossCommunity != null && message.crossCommunity.length) {
                        writer.uint32(/* id 11, wireType 2 =*/90).fork();
                        for (let i = 0; i < message.crossCommunity.length; ++i)
                            writer.bool(message.crossCommunity[i]);
                        writer.ldelim();
                    }
                    if (message.communityA != null && message.communityA.length)
                        for (let i = 0; i < message.communityA.length; ++i)
                            writer.uint32(/* id 12, wireType 2 =*/98).string(message.communityA[i]);
                    if (message.communityB != null && message.communityB.length)
                        for (let i = 0; i < message.communityB.length; ++i)
                            writer.uint32(/* id 13, wireType 2 =*/106).string(message.communityB[i]);
                    if (message.sourceId != null && message.sourceId.length)
                        for (let i = 0; i < message.sourceId.length; ++i)
                            writer.uint32(/* id 14, wireType 2 =*/114).string(message.sourceId[i]);
                    if (message.targetId != null && message.targetId.length)
                        for (let i = 0; i < message.targetId.length; ++i)
                            writer.uint32(/* id 15, wireType 2 =*/122).string(message.targetId[i]);
                    return writer;
                };

                /**
                 * Encodes the specified EdgeColumns message, length delimited. Does not implicitly {@link codescalpel.map.v1.EdgeColumns.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {codescalpel.map.v1.IEdgeColumns} message EdgeColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                EdgeColumns.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes an EdgeColumns message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.EdgeColumns} EdgeColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                EdgeColumns.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.EdgeColumns();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                if (!(message.points && message.points.length))
                                    message.points = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.points.push(reader.double());
                                } else
                                    message.points.push(reader.double());
                                break;
                            }
                        case 2: {
                                if (!(message.offset && message.offset.length))
                                    message.offset = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.offset.push(reader.int32());
                                } else
                                    message.offset.push(reader.int32());
                                break;
                            }
                        case 3: {
                                if (!(message.sourcePortX && message.sourcePortX.length))
                                    message.sourcePortX = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.sourcePortX.push(reader.double());
                                } else
                                    message.sourcePortX.push(reader.double());
                                break;
                            }
                        case 4: {
                                if (!(message.sourcePortY && message.sourcePortY.length))
                                    message.sourcePortY = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.sourcePortY.push(reader.double());
                                } else
                                    message.sourcePortY.push(reader.double());
                                break;
                            }
                        case 5: {
                                if (!(message.targetPortX && message.targetPortX.length))
                                    message.targetPortX = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.targetPortX.push(reader.double());
                                } else
                                    message.targetPortX.push(reader.double());
                                break;
                            }
                        case 6: {
                                if (!(message.targetPortY && message.targetPortY.length))
                                    message.targetPortY = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.targetPortY.push(reader.double());
                                } else
                                    message.targetPortY.push(reader.double());
                                break;
                            }
                        case 7: {
                                if (!(message.arrow && message.arrow.length))
                                    message.arrow = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.arrow.push(reader.int32());
                                } else
                                    message.arrow.push(reader.int32());
                                break;
                            }
                        case 8: {
                                if (!(message.semanticClass && message.semanticClass.length))
                                    message.semanticClass = [];
                                message.semanticClass.push(reader.string());
                                break;
                            }
                        case 9: {
                                if (!(message.weight && message.weight.length))
                                    message.weight = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.weight.push(reader.int32());
                                } else
                                    message.weight.push(reader.int32());
                                break;
                            }
                        case 10: {
                                if (!(message.cornerRadius && message.cornerRadius.length))
                                    message.cornerRadius = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.cornerRadius.push(reader.double());
                                } else
                                    message.cornerRadius.push(reader.double());
                                break;
                            }
                        case 11: {
                                if (!(message.crossCommunity && message.crossCommunity.length))
                                    message.crossCommunity = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.crossCommunity.push(reader.bool());
                                } else
                                    message.crossCommunity.push(reader.bool());
                                break;
                            }
                        case 12: {
                                if (!(message.communityA && message.communityA.length))
                                    message.communityA = [];
                                message.communityA.push(reader.string());
                                break;
                            }
                        case 13: {
                                if (!(message.communityB && message.communityB.length))
                                    message.communityB = [];
                                message.communityB.push(reader.string());
                                break;
                            }
                        case 14: {
                                if (!(message.sourceId && message.sourceId.length))
                                    message.sourceId = [];
                                message.sourceId.push(reader.string());
                                break;
                            }
                        case 15: {
                                if (!(message.targetId && message.targetId.length))
                                    message.targetId = [];
                                message.targetId.push(reader.string());
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes an EdgeColumns message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.EdgeColumns} EdgeColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                EdgeColumns.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies an EdgeColumns message.
                 * @function verify
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                EdgeColumns.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.points != null && Object.hasOwnProperty.call(message, "points")) {
                        if (!Array.isArray(message.points))
                            return "points: array expected";
                        for (let i = 0; i < message.points.length; ++i)
                            if (typeof message.points[i] !== "number")
                                return "points: number[] expected";
                    }
                    if (message.offset != null && Object.hasOwnProperty.call(message, "offset")) {
                        if (!Array.isArray(message.offset))
                            return "offset: array expected";
                        for (let i = 0; i < message.offset.length; ++i)
                            if (!$util.isInteger(message.offset[i]))
                                return "offset: integer[] expected";
                    }
                    if (message.sourcePortX != null && Object.hasOwnProperty.call(message, "sourcePortX")) {
                        if (!Array.isArray(message.sourcePortX))
                            return "sourcePortX: array expected";
                        for (let i = 0; i < message.sourcePortX.length; ++i)
                            if (typeof message.sourcePortX[i] !== "number")
                                return "sourcePortX: number[] expected";
                    }
                    if (message.sourcePortY != null && Object.hasOwnProperty.call(message, "sourcePortY")) {
                        if (!Array.isArray(message.sourcePortY))
                            return "sourcePortY: array expected";
                        for (let i = 0; i < message.sourcePortY.length; ++i)
                            if (typeof message.sourcePortY[i] !== "number")
                                return "sourcePortY: number[] expected";
                    }
                    if (message.targetPortX != null && Object.hasOwnProperty.call(message, "targetPortX")) {
                        if (!Array.isArray(message.targetPortX))
                            return "targetPortX: array expected";
                        for (let i = 0; i < message.targetPortX.length; ++i)
                            if (typeof message.targetPortX[i] !== "number")
                                return "targetPortX: number[] expected";
                    }
                    if (message.targetPortY != null && Object.hasOwnProperty.call(message, "targetPortY")) {
                        if (!Array.isArray(message.targetPortY))
                            return "targetPortY: array expected";
                        for (let i = 0; i < message.targetPortY.length; ++i)
                            if (typeof message.targetPortY[i] !== "number")
                                return "targetPortY: number[] expected";
                    }
                    if (message.arrow != null && Object.hasOwnProperty.call(message, "arrow")) {
                        if (!Array.isArray(message.arrow))
                            return "arrow: array expected";
                        for (let i = 0; i < message.arrow.length; ++i)
                            if (!$util.isInteger(message.arrow[i]))
                                return "arrow: integer[] expected";
                    }
                    if (message.semanticClass != null && Object.hasOwnProperty.call(message, "semanticClass")) {
                        if (!Array.isArray(message.semanticClass))
                            return "semanticClass: array expected";
                        for (let i = 0; i < message.semanticClass.length; ++i)
                            if (!$util.isString(message.semanticClass[i]))
                                return "semanticClass: string[] expected";
                    }
                    if (message.weight != null && Object.hasOwnProperty.call(message, "weight")) {
                        if (!Array.isArray(message.weight))
                            return "weight: array expected";
                        for (let i = 0; i < message.weight.length; ++i)
                            if (!$util.isInteger(message.weight[i]))
                                return "weight: integer[] expected";
                    }
                    if (message.cornerRadius != null && Object.hasOwnProperty.call(message, "cornerRadius")) {
                        if (!Array.isArray(message.cornerRadius))
                            return "cornerRadius: array expected";
                        for (let i = 0; i < message.cornerRadius.length; ++i)
                            if (typeof message.cornerRadius[i] !== "number")
                                return "cornerRadius: number[] expected";
                    }
                    if (message.crossCommunity != null && Object.hasOwnProperty.call(message, "crossCommunity")) {
                        if (!Array.isArray(message.crossCommunity))
                            return "crossCommunity: array expected";
                        for (let i = 0; i < message.crossCommunity.length; ++i)
                            if (typeof message.crossCommunity[i] !== "boolean")
                                return "crossCommunity: boolean[] expected";
                    }
                    if (message.communityA != null && Object.hasOwnProperty.call(message, "communityA")) {
                        if (!Array.isArray(message.communityA))
                            return "communityA: array expected";
                        for (let i = 0; i < message.communityA.length; ++i)
                            if (!$util.isString(message.communityA[i]))
                                return "communityA: string[] expected";
                    }
                    if (message.communityB != null && Object.hasOwnProperty.call(message, "communityB")) {
                        if (!Array.isArray(message.communityB))
                            return "communityB: array expected";
                        for (let i = 0; i < message.communityB.length; ++i)
                            if (!$util.isString(message.communityB[i]))
                                return "communityB: string[] expected";
                    }
                    if (message.sourceId != null && Object.hasOwnProperty.call(message, "sourceId")) {
                        if (!Array.isArray(message.sourceId))
                            return "sourceId: array expected";
                        for (let i = 0; i < message.sourceId.length; ++i)
                            if (!$util.isString(message.sourceId[i]))
                                return "sourceId: string[] expected";
                    }
                    if (message.targetId != null && Object.hasOwnProperty.call(message, "targetId")) {
                        if (!Array.isArray(message.targetId))
                            return "targetId: array expected";
                        for (let i = 0; i < message.targetId.length; ++i)
                            if (!$util.isString(message.targetId[i]))
                                return "targetId: string[] expected";
                    }
                    return null;
                };

                /**
                 * Creates an EdgeColumns message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.EdgeColumns} EdgeColumns
                 */
                EdgeColumns.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.EdgeColumns)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.EdgeColumns: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.EdgeColumns();
                    if (object.points) {
                        if (!Array.isArray(object.points))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.points: array expected");
                        message.points = [];
                        for (let i = 0; i < object.points.length; ++i)
                            message.points[i] = Number(object.points[i]);
                    }
                    if (object.offset) {
                        if (!Array.isArray(object.offset))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.offset: array expected");
                        message.offset = [];
                        for (let i = 0; i < object.offset.length; ++i)
                            message.offset[i] = object.offset[i] | 0;
                    }
                    if (object.sourcePortX) {
                        if (!Array.isArray(object.sourcePortX))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.sourcePortX: array expected");
                        message.sourcePortX = [];
                        for (let i = 0; i < object.sourcePortX.length; ++i)
                            message.sourcePortX[i] = Number(object.sourcePortX[i]);
                    }
                    if (object.sourcePortY) {
                        if (!Array.isArray(object.sourcePortY))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.sourcePortY: array expected");
                        message.sourcePortY = [];
                        for (let i = 0; i < object.sourcePortY.length; ++i)
                            message.sourcePortY[i] = Number(object.sourcePortY[i]);
                    }
                    if (object.targetPortX) {
                        if (!Array.isArray(object.targetPortX))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.targetPortX: array expected");
                        message.targetPortX = [];
                        for (let i = 0; i < object.targetPortX.length; ++i)
                            message.targetPortX[i] = Number(object.targetPortX[i]);
                    }
                    if (object.targetPortY) {
                        if (!Array.isArray(object.targetPortY))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.targetPortY: array expected");
                        message.targetPortY = [];
                        for (let i = 0; i < object.targetPortY.length; ++i)
                            message.targetPortY[i] = Number(object.targetPortY[i]);
                    }
                    if (object.arrow) {
                        if (!Array.isArray(object.arrow))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.arrow: array expected");
                        message.arrow = [];
                        for (let i = 0; i < object.arrow.length; ++i)
                            message.arrow[i] = object.arrow[i] | 0;
                    }
                    if (object.semanticClass) {
                        if (!Array.isArray(object.semanticClass))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.semanticClass: array expected");
                        message.semanticClass = [];
                        for (let i = 0; i < object.semanticClass.length; ++i)
                            message.semanticClass[i] = String(object.semanticClass[i]);
                    }
                    if (object.weight) {
                        if (!Array.isArray(object.weight))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.weight: array expected");
                        message.weight = [];
                        for (let i = 0; i < object.weight.length; ++i)
                            message.weight[i] = object.weight[i] | 0;
                    }
                    if (object.cornerRadius) {
                        if (!Array.isArray(object.cornerRadius))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.cornerRadius: array expected");
                        message.cornerRadius = [];
                        for (let i = 0; i < object.cornerRadius.length; ++i)
                            message.cornerRadius[i] = Number(object.cornerRadius[i]);
                    }
                    if (object.crossCommunity) {
                        if (!Array.isArray(object.crossCommunity))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.crossCommunity: array expected");
                        message.crossCommunity = [];
                        for (let i = 0; i < object.crossCommunity.length; ++i)
                            message.crossCommunity[i] = Boolean(object.crossCommunity[i]);
                    }
                    if (object.communityA) {
                        if (!Array.isArray(object.communityA))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.communityA: array expected");
                        message.communityA = [];
                        for (let i = 0; i < object.communityA.length; ++i)
                            message.communityA[i] = String(object.communityA[i]);
                    }
                    if (object.communityB) {
                        if (!Array.isArray(object.communityB))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.communityB: array expected");
                        message.communityB = [];
                        for (let i = 0; i < object.communityB.length; ++i)
                            message.communityB[i] = String(object.communityB[i]);
                    }
                    if (object.sourceId) {
                        if (!Array.isArray(object.sourceId))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.sourceId: array expected");
                        message.sourceId = [];
                        for (let i = 0; i < object.sourceId.length; ++i)
                            message.sourceId[i] = String(object.sourceId[i]);
                    }
                    if (object.targetId) {
                        if (!Array.isArray(object.targetId))
                            throw TypeError(".codescalpel.map.v1.EdgeColumns.targetId: array expected");
                        message.targetId = [];
                        for (let i = 0; i < object.targetId.length; ++i)
                            message.targetId[i] = String(object.targetId[i]);
                    }
                    return message;
                };

                /**
                 * Creates a plain object from an EdgeColumns message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {codescalpel.map.v1.EdgeColumns} message EdgeColumns
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                EdgeColumns.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.points = [];
                        object.offset = [];
                        object.sourcePortX = [];
                        object.sourcePortY = [];
                        object.targetPortX = [];
                        object.targetPortY = [];
                        object.arrow = [];
                        object.semanticClass = [];
                        object.weight = [];
                        object.cornerRadius = [];
                        object.crossCommunity = [];
                        object.communityA = [];
                        object.communityB = [];
                        object.sourceId = [];
                        object.targetId = [];
                    }
                    if (message.points && message.points.length) {
                        object.points = [];
                        for (let j = 0; j < message.points.length; ++j)
                            object.points[j] = options.json && !isFinite(message.points[j]) ? String(message.points[j]) : message.points[j];
                    }
                    if (message.offset && message.offset.length) {
                        object.offset = [];
                        for (let j = 0; j < message.offset.length; ++j)
                            object.offset[j] = message.offset[j];
                    }
                    if (message.sourcePortX && message.sourcePortX.length) {
                        object.sourcePortX = [];
                        for (let j = 0; j < message.sourcePortX.length; ++j)
                            object.sourcePortX[j] = options.json && !isFinite(message.sourcePortX[j]) ? String(message.sourcePortX[j]) : message.sourcePortX[j];
                    }
                    if (message.sourcePortY && message.sourcePortY.length) {
                        object.sourcePortY = [];
                        for (let j = 0; j < message.sourcePortY.length; ++j)
                            object.sourcePortY[j] = options.json && !isFinite(message.sourcePortY[j]) ? String(message.sourcePortY[j]) : message.sourcePortY[j];
                    }
                    if (message.targetPortX && message.targetPortX.length) {
                        object.targetPortX = [];
                        for (let j = 0; j < message.targetPortX.length; ++j)
                            object.targetPortX[j] = options.json && !isFinite(message.targetPortX[j]) ? String(message.targetPortX[j]) : message.targetPortX[j];
                    }
                    if (message.targetPortY && message.targetPortY.length) {
                        object.targetPortY = [];
                        for (let j = 0; j < message.targetPortY.length; ++j)
                            object.targetPortY[j] = options.json && !isFinite(message.targetPortY[j]) ? String(message.targetPortY[j]) : message.targetPortY[j];
                    }
                    if (message.arrow && message.arrow.length) {
                        object.arrow = [];
                        for (let j = 0; j < message.arrow.length; ++j)
                            object.arrow[j] = message.arrow[j];
                    }
                    if (message.semanticClass && message.semanticClass.length) {
                        object.semanticClass = [];
                        for (let j = 0; j < message.semanticClass.length; ++j)
                            object.semanticClass[j] = message.semanticClass[j];
                    }
                    if (message.weight && message.weight.length) {
                        object.weight = [];
                        for (let j = 0; j < message.weight.length; ++j)
                            object.weight[j] = message.weight[j];
                    }
                    if (message.cornerRadius && message.cornerRadius.length) {
                        object.cornerRadius = [];
                        for (let j = 0; j < message.cornerRadius.length; ++j)
                            object.cornerRadius[j] = options.json && !isFinite(message.cornerRadius[j]) ? String(message.cornerRadius[j]) : message.cornerRadius[j];
                    }
                    if (message.crossCommunity && message.crossCommunity.length) {
                        object.crossCommunity = [];
                        for (let j = 0; j < message.crossCommunity.length; ++j)
                            object.crossCommunity[j] = message.crossCommunity[j];
                    }
                    if (message.communityA && message.communityA.length) {
                        object.communityA = [];
                        for (let j = 0; j < message.communityA.length; ++j)
                            object.communityA[j] = message.communityA[j];
                    }
                    if (message.communityB && message.communityB.length) {
                        object.communityB = [];
                        for (let j = 0; j < message.communityB.length; ++j)
                            object.communityB[j] = message.communityB[j];
                    }
                    if (message.sourceId && message.sourceId.length) {
                        object.sourceId = [];
                        for (let j = 0; j < message.sourceId.length; ++j)
                            object.sourceId[j] = message.sourceId[j];
                    }
                    if (message.targetId && message.targetId.length) {
                        object.targetId = [];
                        for (let j = 0; j < message.targetId.length; ++j)
                            object.targetId[j] = message.targetId[j];
                    }
                    return object;
                };

                /**
                 * Converts this EdgeColumns to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                EdgeColumns.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for EdgeColumns
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.EdgeColumns
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                EdgeColumns.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.EdgeColumns";
                };

                return EdgeColumns;
            })();

            v1.CardColumns = (function() {

                /**
                 * Properties of a CardColumns.
                 * @memberof codescalpel.map.v1
                 * @interface ICardColumns
                 * @property {Array.<string>|null} [id] CardColumns id
                 * @property {Array.<number>|null} [x] CardColumns x
                 * @property {Array.<number>|null} [y] CardColumns y
                 * @property {Array.<number>|null} [w] CardColumns w
                 * @property {Array.<number>|null} [h] CardColumns h
                 * @property {Array.<string>|null} [title] CardColumns title
                 * @property {Array.<string>|null} [subtitle] CardColumns subtitle
                 * @property {Array.<string>|null} [communityId] CardColumns communityId
                 * @property {Array.<number>|null} [level] CardColumns level
                 * @property {Array.<number>|null} [symbolCount] CardColumns symbolCount
                 * @property {Array.<number>|null} [areaTier] CardColumns areaTier
                 */

                /**
                 * Constructs a new CardColumns.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a CardColumns.
                 * @implements ICardColumns
                 * @constructor
                 * @param {codescalpel.map.v1.ICardColumns=} [properties] Properties to set
                 */
                function CardColumns(properties) {
                    this.id = [];
                    this.x = [];
                    this.y = [];
                    this.w = [];
                    this.h = [];
                    this.title = [];
                    this.subtitle = [];
                    this.communityId = [];
                    this.level = [];
                    this.symbolCount = [];
                    this.areaTier = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * CardColumns id.
                 * @member {Array.<string>} id
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.id = $util.emptyArray;

                /**
                 * CardColumns x.
                 * @member {Array.<number>} x
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.x = $util.emptyArray;

                /**
                 * CardColumns y.
                 * @member {Array.<number>} y
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.y = $util.emptyArray;

                /**
                 * CardColumns w.
                 * @member {Array.<number>} w
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.w = $util.emptyArray;

                /**
                 * CardColumns h.
                 * @member {Array.<number>} h
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.h = $util.emptyArray;

                /**
                 * CardColumns title.
                 * @member {Array.<string>} title
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.title = $util.emptyArray;

                /**
                 * CardColumns subtitle.
                 * @member {Array.<string>} subtitle
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.subtitle = $util.emptyArray;

                /**
                 * CardColumns communityId.
                 * @member {Array.<string>} communityId
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.communityId = $util.emptyArray;

                /**
                 * CardColumns level.
                 * @member {Array.<number>} level
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.level = $util.emptyArray;

                /**
                 * CardColumns symbolCount.
                 * @member {Array.<number>} symbolCount
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.symbolCount = $util.emptyArray;

                /**
                 * CardColumns areaTier.
                 * @member {Array.<number>} areaTier
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 */
                CardColumns.prototype.areaTier = $util.emptyArray;

                /**
                 * Creates a new CardColumns instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {codescalpel.map.v1.ICardColumns=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.CardColumns} CardColumns instance
                 */
                CardColumns.create = function create(properties) {
                    return new CardColumns(properties);
                };

                /**
                 * Encodes the specified CardColumns message. Does not implicitly {@link codescalpel.map.v1.CardColumns.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {codescalpel.map.v1.ICardColumns} message CardColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                CardColumns.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.id != null && message.id.length)
                        for (let i = 0; i < message.id.length; ++i)
                            writer.uint32(/* id 1, wireType 2 =*/10).string(message.id[i]);
                    if (message.x != null && message.x.length) {
                        writer.uint32(/* id 2, wireType 2 =*/18).fork();
                        for (let i = 0; i < message.x.length; ++i)
                            writer.double(message.x[i]);
                        writer.ldelim();
                    }
                    if (message.y != null && message.y.length) {
                        writer.uint32(/* id 3, wireType 2 =*/26).fork();
                        for (let i = 0; i < message.y.length; ++i)
                            writer.double(message.y[i]);
                        writer.ldelim();
                    }
                    if (message.w != null && message.w.length) {
                        writer.uint32(/* id 4, wireType 2 =*/34).fork();
                        for (let i = 0; i < message.w.length; ++i)
                            writer.double(message.w[i]);
                        writer.ldelim();
                    }
                    if (message.h != null && message.h.length) {
                        writer.uint32(/* id 5, wireType 2 =*/42).fork();
                        for (let i = 0; i < message.h.length; ++i)
                            writer.double(message.h[i]);
                        writer.ldelim();
                    }
                    if (message.title != null && message.title.length)
                        for (let i = 0; i < message.title.length; ++i)
                            writer.uint32(/* id 6, wireType 2 =*/50).string(message.title[i]);
                    if (message.subtitle != null && message.subtitle.length)
                        for (let i = 0; i < message.subtitle.length; ++i)
                            writer.uint32(/* id 7, wireType 2 =*/58).string(message.subtitle[i]);
                    if (message.communityId != null && message.communityId.length)
                        for (let i = 0; i < message.communityId.length; ++i)
                            writer.uint32(/* id 8, wireType 2 =*/66).string(message.communityId[i]);
                    if (message.level != null && message.level.length) {
                        writer.uint32(/* id 9, wireType 2 =*/74).fork();
                        for (let i = 0; i < message.level.length; ++i)
                            writer.int32(message.level[i]);
                        writer.ldelim();
                    }
                    if (message.symbolCount != null && message.symbolCount.length) {
                        writer.uint32(/* id 10, wireType 2 =*/82).fork();
                        for (let i = 0; i < message.symbolCount.length; ++i)
                            writer.int32(message.symbolCount[i]);
                        writer.ldelim();
                    }
                    if (message.areaTier != null && message.areaTier.length) {
                        writer.uint32(/* id 11, wireType 2 =*/90).fork();
                        for (let i = 0; i < message.areaTier.length; ++i)
                            writer.int32(message.areaTier[i]);
                        writer.ldelim();
                    }
                    return writer;
                };

                /**
                 * Encodes the specified CardColumns message, length delimited. Does not implicitly {@link codescalpel.map.v1.CardColumns.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {codescalpel.map.v1.ICardColumns} message CardColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                CardColumns.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a CardColumns message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.CardColumns} CardColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                CardColumns.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.CardColumns();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                if (!(message.id && message.id.length))
                                    message.id = [];
                                message.id.push(reader.string());
                                break;
                            }
                        case 2: {
                                if (!(message.x && message.x.length))
                                    message.x = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.x.push(reader.double());
                                } else
                                    message.x.push(reader.double());
                                break;
                            }
                        case 3: {
                                if (!(message.y && message.y.length))
                                    message.y = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.y.push(reader.double());
                                } else
                                    message.y.push(reader.double());
                                break;
                            }
                        case 4: {
                                if (!(message.w && message.w.length))
                                    message.w = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.w.push(reader.double());
                                } else
                                    message.w.push(reader.double());
                                break;
                            }
                        case 5: {
                                if (!(message.h && message.h.length))
                                    message.h = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.h.push(reader.double());
                                } else
                                    message.h.push(reader.double());
                                break;
                            }
                        case 6: {
                                if (!(message.title && message.title.length))
                                    message.title = [];
                                message.title.push(reader.string());
                                break;
                            }
                        case 7: {
                                if (!(message.subtitle && message.subtitle.length))
                                    message.subtitle = [];
                                message.subtitle.push(reader.string());
                                break;
                            }
                        case 8: {
                                if (!(message.communityId && message.communityId.length))
                                    message.communityId = [];
                                message.communityId.push(reader.string());
                                break;
                            }
                        case 9: {
                                if (!(message.level && message.level.length))
                                    message.level = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.level.push(reader.int32());
                                } else
                                    message.level.push(reader.int32());
                                break;
                            }
                        case 10: {
                                if (!(message.symbolCount && message.symbolCount.length))
                                    message.symbolCount = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.symbolCount.push(reader.int32());
                                } else
                                    message.symbolCount.push(reader.int32());
                                break;
                            }
                        case 11: {
                                if (!(message.areaTier && message.areaTier.length))
                                    message.areaTier = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.areaTier.push(reader.int32());
                                } else
                                    message.areaTier.push(reader.int32());
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a CardColumns message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.CardColumns} CardColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                CardColumns.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a CardColumns message.
                 * @function verify
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                CardColumns.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.id != null && Object.hasOwnProperty.call(message, "id")) {
                        if (!Array.isArray(message.id))
                            return "id: array expected";
                        for (let i = 0; i < message.id.length; ++i)
                            if (!$util.isString(message.id[i]))
                                return "id: string[] expected";
                    }
                    if (message.x != null && Object.hasOwnProperty.call(message, "x")) {
                        if (!Array.isArray(message.x))
                            return "x: array expected";
                        for (let i = 0; i < message.x.length; ++i)
                            if (typeof message.x[i] !== "number")
                                return "x: number[] expected";
                    }
                    if (message.y != null && Object.hasOwnProperty.call(message, "y")) {
                        if (!Array.isArray(message.y))
                            return "y: array expected";
                        for (let i = 0; i < message.y.length; ++i)
                            if (typeof message.y[i] !== "number")
                                return "y: number[] expected";
                    }
                    if (message.w != null && Object.hasOwnProperty.call(message, "w")) {
                        if (!Array.isArray(message.w))
                            return "w: array expected";
                        for (let i = 0; i < message.w.length; ++i)
                            if (typeof message.w[i] !== "number")
                                return "w: number[] expected";
                    }
                    if (message.h != null && Object.hasOwnProperty.call(message, "h")) {
                        if (!Array.isArray(message.h))
                            return "h: array expected";
                        for (let i = 0; i < message.h.length; ++i)
                            if (typeof message.h[i] !== "number")
                                return "h: number[] expected";
                    }
                    if (message.title != null && Object.hasOwnProperty.call(message, "title")) {
                        if (!Array.isArray(message.title))
                            return "title: array expected";
                        for (let i = 0; i < message.title.length; ++i)
                            if (!$util.isString(message.title[i]))
                                return "title: string[] expected";
                    }
                    if (message.subtitle != null && Object.hasOwnProperty.call(message, "subtitle")) {
                        if (!Array.isArray(message.subtitle))
                            return "subtitle: array expected";
                        for (let i = 0; i < message.subtitle.length; ++i)
                            if (!$util.isString(message.subtitle[i]))
                                return "subtitle: string[] expected";
                    }
                    if (message.communityId != null && Object.hasOwnProperty.call(message, "communityId")) {
                        if (!Array.isArray(message.communityId))
                            return "communityId: array expected";
                        for (let i = 0; i < message.communityId.length; ++i)
                            if (!$util.isString(message.communityId[i]))
                                return "communityId: string[] expected";
                    }
                    if (message.level != null && Object.hasOwnProperty.call(message, "level")) {
                        if (!Array.isArray(message.level))
                            return "level: array expected";
                        for (let i = 0; i < message.level.length; ++i)
                            if (!$util.isInteger(message.level[i]))
                                return "level: integer[] expected";
                    }
                    if (message.symbolCount != null && Object.hasOwnProperty.call(message, "symbolCount")) {
                        if (!Array.isArray(message.symbolCount))
                            return "symbolCount: array expected";
                        for (let i = 0; i < message.symbolCount.length; ++i)
                            if (!$util.isInteger(message.symbolCount[i]))
                                return "symbolCount: integer[] expected";
                    }
                    if (message.areaTier != null && Object.hasOwnProperty.call(message, "areaTier")) {
                        if (!Array.isArray(message.areaTier))
                            return "areaTier: array expected";
                        for (let i = 0; i < message.areaTier.length; ++i)
                            if (!$util.isInteger(message.areaTier[i]))
                                return "areaTier: integer[] expected";
                    }
                    return null;
                };

                /**
                 * Creates a CardColumns message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.CardColumns} CardColumns
                 */
                CardColumns.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.CardColumns)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.CardColumns: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.CardColumns();
                    if (object.id) {
                        if (!Array.isArray(object.id))
                            throw TypeError(".codescalpel.map.v1.CardColumns.id: array expected");
                        message.id = [];
                        for (let i = 0; i < object.id.length; ++i)
                            message.id[i] = String(object.id[i]);
                    }
                    if (object.x) {
                        if (!Array.isArray(object.x))
                            throw TypeError(".codescalpel.map.v1.CardColumns.x: array expected");
                        message.x = [];
                        for (let i = 0; i < object.x.length; ++i)
                            message.x[i] = Number(object.x[i]);
                    }
                    if (object.y) {
                        if (!Array.isArray(object.y))
                            throw TypeError(".codescalpel.map.v1.CardColumns.y: array expected");
                        message.y = [];
                        for (let i = 0; i < object.y.length; ++i)
                            message.y[i] = Number(object.y[i]);
                    }
                    if (object.w) {
                        if (!Array.isArray(object.w))
                            throw TypeError(".codescalpel.map.v1.CardColumns.w: array expected");
                        message.w = [];
                        for (let i = 0; i < object.w.length; ++i)
                            message.w[i] = Number(object.w[i]);
                    }
                    if (object.h) {
                        if (!Array.isArray(object.h))
                            throw TypeError(".codescalpel.map.v1.CardColumns.h: array expected");
                        message.h = [];
                        for (let i = 0; i < object.h.length; ++i)
                            message.h[i] = Number(object.h[i]);
                    }
                    if (object.title) {
                        if (!Array.isArray(object.title))
                            throw TypeError(".codescalpel.map.v1.CardColumns.title: array expected");
                        message.title = [];
                        for (let i = 0; i < object.title.length; ++i)
                            message.title[i] = String(object.title[i]);
                    }
                    if (object.subtitle) {
                        if (!Array.isArray(object.subtitle))
                            throw TypeError(".codescalpel.map.v1.CardColumns.subtitle: array expected");
                        message.subtitle = [];
                        for (let i = 0; i < object.subtitle.length; ++i)
                            message.subtitle[i] = String(object.subtitle[i]);
                    }
                    if (object.communityId) {
                        if (!Array.isArray(object.communityId))
                            throw TypeError(".codescalpel.map.v1.CardColumns.communityId: array expected");
                        message.communityId = [];
                        for (let i = 0; i < object.communityId.length; ++i)
                            message.communityId[i] = String(object.communityId[i]);
                    }
                    if (object.level) {
                        if (!Array.isArray(object.level))
                            throw TypeError(".codescalpel.map.v1.CardColumns.level: array expected");
                        message.level = [];
                        for (let i = 0; i < object.level.length; ++i)
                            message.level[i] = object.level[i] | 0;
                    }
                    if (object.symbolCount) {
                        if (!Array.isArray(object.symbolCount))
                            throw TypeError(".codescalpel.map.v1.CardColumns.symbolCount: array expected");
                        message.symbolCount = [];
                        for (let i = 0; i < object.symbolCount.length; ++i)
                            message.symbolCount[i] = object.symbolCount[i] | 0;
                    }
                    if (object.areaTier) {
                        if (!Array.isArray(object.areaTier))
                            throw TypeError(".codescalpel.map.v1.CardColumns.areaTier: array expected");
                        message.areaTier = [];
                        for (let i = 0; i < object.areaTier.length; ++i)
                            message.areaTier[i] = object.areaTier[i] | 0;
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a CardColumns message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {codescalpel.map.v1.CardColumns} message CardColumns
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                CardColumns.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.id = [];
                        object.x = [];
                        object.y = [];
                        object.w = [];
                        object.h = [];
                        object.title = [];
                        object.subtitle = [];
                        object.communityId = [];
                        object.level = [];
                        object.symbolCount = [];
                        object.areaTier = [];
                    }
                    if (message.id && message.id.length) {
                        object.id = [];
                        for (let j = 0; j < message.id.length; ++j)
                            object.id[j] = message.id[j];
                    }
                    if (message.x && message.x.length) {
                        object.x = [];
                        for (let j = 0; j < message.x.length; ++j)
                            object.x[j] = options.json && !isFinite(message.x[j]) ? String(message.x[j]) : message.x[j];
                    }
                    if (message.y && message.y.length) {
                        object.y = [];
                        for (let j = 0; j < message.y.length; ++j)
                            object.y[j] = options.json && !isFinite(message.y[j]) ? String(message.y[j]) : message.y[j];
                    }
                    if (message.w && message.w.length) {
                        object.w = [];
                        for (let j = 0; j < message.w.length; ++j)
                            object.w[j] = options.json && !isFinite(message.w[j]) ? String(message.w[j]) : message.w[j];
                    }
                    if (message.h && message.h.length) {
                        object.h = [];
                        for (let j = 0; j < message.h.length; ++j)
                            object.h[j] = options.json && !isFinite(message.h[j]) ? String(message.h[j]) : message.h[j];
                    }
                    if (message.title && message.title.length) {
                        object.title = [];
                        for (let j = 0; j < message.title.length; ++j)
                            object.title[j] = message.title[j];
                    }
                    if (message.subtitle && message.subtitle.length) {
                        object.subtitle = [];
                        for (let j = 0; j < message.subtitle.length; ++j)
                            object.subtitle[j] = message.subtitle[j];
                    }
                    if (message.communityId && message.communityId.length) {
                        object.communityId = [];
                        for (let j = 0; j < message.communityId.length; ++j)
                            object.communityId[j] = message.communityId[j];
                    }
                    if (message.level && message.level.length) {
                        object.level = [];
                        for (let j = 0; j < message.level.length; ++j)
                            object.level[j] = message.level[j];
                    }
                    if (message.symbolCount && message.symbolCount.length) {
                        object.symbolCount = [];
                        for (let j = 0; j < message.symbolCount.length; ++j)
                            object.symbolCount[j] = message.symbolCount[j];
                    }
                    if (message.areaTier && message.areaTier.length) {
                        object.areaTier = [];
                        for (let j = 0; j < message.areaTier.length; ++j)
                            object.areaTier[j] = message.areaTier[j];
                    }
                    return object;
                };

                /**
                 * Converts this CardColumns to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.CardColumns
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                CardColumns.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for CardColumns
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.CardColumns
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                CardColumns.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.CardColumns";
                };

                return CardColumns;
            })();

            v1.ContainerColumns = (function() {

                /**
                 * Properties of a ContainerColumns.
                 * @memberof codescalpel.map.v1
                 * @interface IContainerColumns
                 * @property {Array.<string>|null} [id] ContainerColumns id
                 * @property {Array.<number>|null} [x] ContainerColumns x
                 * @property {Array.<number>|null} [y] ContainerColumns y
                 * @property {Array.<number>|null} [w] ContainerColumns w
                 * @property {Array.<number>|null} [h] ContainerColumns h
                 * @property {Array.<number>|null} [level] ContainerColumns level
                 * @property {Array.<string>|null} [label] ContainerColumns label
                 * @property {Array.<number>|null} [nodeCount] ContainerColumns nodeCount
                 * @property {Array.<number>|null} [fileCount] ContainerColumns fileCount
                 */

                /**
                 * Constructs a new ContainerColumns.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a ContainerColumns.
                 * @implements IContainerColumns
                 * @constructor
                 * @param {codescalpel.map.v1.IContainerColumns=} [properties] Properties to set
                 */
                function ContainerColumns(properties) {
                    this.id = [];
                    this.x = [];
                    this.y = [];
                    this.w = [];
                    this.h = [];
                    this.level = [];
                    this.label = [];
                    this.nodeCount = [];
                    this.fileCount = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * ContainerColumns id.
                 * @member {Array.<string>} id
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.id = $util.emptyArray;

                /**
                 * ContainerColumns x.
                 * @member {Array.<number>} x
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.x = $util.emptyArray;

                /**
                 * ContainerColumns y.
                 * @member {Array.<number>} y
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.y = $util.emptyArray;

                /**
                 * ContainerColumns w.
                 * @member {Array.<number>} w
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.w = $util.emptyArray;

                /**
                 * ContainerColumns h.
                 * @member {Array.<number>} h
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.h = $util.emptyArray;

                /**
                 * ContainerColumns level.
                 * @member {Array.<number>} level
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.level = $util.emptyArray;

                /**
                 * ContainerColumns label.
                 * @member {Array.<string>} label
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.label = $util.emptyArray;

                /**
                 * ContainerColumns nodeCount.
                 * @member {Array.<number>} nodeCount
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.nodeCount = $util.emptyArray;

                /**
                 * ContainerColumns fileCount.
                 * @member {Array.<number>} fileCount
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 */
                ContainerColumns.prototype.fileCount = $util.emptyArray;

                /**
                 * Creates a new ContainerColumns instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {codescalpel.map.v1.IContainerColumns=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.ContainerColumns} ContainerColumns instance
                 */
                ContainerColumns.create = function create(properties) {
                    return new ContainerColumns(properties);
                };

                /**
                 * Encodes the specified ContainerColumns message. Does not implicitly {@link codescalpel.map.v1.ContainerColumns.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {codescalpel.map.v1.IContainerColumns} message ContainerColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                ContainerColumns.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.id != null && message.id.length)
                        for (let i = 0; i < message.id.length; ++i)
                            writer.uint32(/* id 1, wireType 2 =*/10).string(message.id[i]);
                    if (message.x != null && message.x.length) {
                        writer.uint32(/* id 2, wireType 2 =*/18).fork();
                        for (let i = 0; i < message.x.length; ++i)
                            writer.double(message.x[i]);
                        writer.ldelim();
                    }
                    if (message.y != null && message.y.length) {
                        writer.uint32(/* id 3, wireType 2 =*/26).fork();
                        for (let i = 0; i < message.y.length; ++i)
                            writer.double(message.y[i]);
                        writer.ldelim();
                    }
                    if (message.w != null && message.w.length) {
                        writer.uint32(/* id 4, wireType 2 =*/34).fork();
                        for (let i = 0; i < message.w.length; ++i)
                            writer.double(message.w[i]);
                        writer.ldelim();
                    }
                    if (message.h != null && message.h.length) {
                        writer.uint32(/* id 5, wireType 2 =*/42).fork();
                        for (let i = 0; i < message.h.length; ++i)
                            writer.double(message.h[i]);
                        writer.ldelim();
                    }
                    if (message.level != null && message.level.length) {
                        writer.uint32(/* id 6, wireType 2 =*/50).fork();
                        for (let i = 0; i < message.level.length; ++i)
                            writer.int32(message.level[i]);
                        writer.ldelim();
                    }
                    if (message.label != null && message.label.length)
                        for (let i = 0; i < message.label.length; ++i)
                            writer.uint32(/* id 7, wireType 2 =*/58).string(message.label[i]);
                    if (message.nodeCount != null && message.nodeCount.length) {
                        writer.uint32(/* id 8, wireType 2 =*/66).fork();
                        for (let i = 0; i < message.nodeCount.length; ++i)
                            writer.int32(message.nodeCount[i]);
                        writer.ldelim();
                    }
                    if (message.fileCount != null && message.fileCount.length) {
                        writer.uint32(/* id 9, wireType 2 =*/74).fork();
                        for (let i = 0; i < message.fileCount.length; ++i)
                            writer.int32(message.fileCount[i]);
                        writer.ldelim();
                    }
                    return writer;
                };

                /**
                 * Encodes the specified ContainerColumns message, length delimited. Does not implicitly {@link codescalpel.map.v1.ContainerColumns.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {codescalpel.map.v1.IContainerColumns} message ContainerColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                ContainerColumns.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a ContainerColumns message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.ContainerColumns} ContainerColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                ContainerColumns.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.ContainerColumns();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                if (!(message.id && message.id.length))
                                    message.id = [];
                                message.id.push(reader.string());
                                break;
                            }
                        case 2: {
                                if (!(message.x && message.x.length))
                                    message.x = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.x.push(reader.double());
                                } else
                                    message.x.push(reader.double());
                                break;
                            }
                        case 3: {
                                if (!(message.y && message.y.length))
                                    message.y = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.y.push(reader.double());
                                } else
                                    message.y.push(reader.double());
                                break;
                            }
                        case 4: {
                                if (!(message.w && message.w.length))
                                    message.w = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.w.push(reader.double());
                                } else
                                    message.w.push(reader.double());
                                break;
                            }
                        case 5: {
                                if (!(message.h && message.h.length))
                                    message.h = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.h.push(reader.double());
                                } else
                                    message.h.push(reader.double());
                                break;
                            }
                        case 6: {
                                if (!(message.level && message.level.length))
                                    message.level = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.level.push(reader.int32());
                                } else
                                    message.level.push(reader.int32());
                                break;
                            }
                        case 7: {
                                if (!(message.label && message.label.length))
                                    message.label = [];
                                message.label.push(reader.string());
                                break;
                            }
                        case 8: {
                                if (!(message.nodeCount && message.nodeCount.length))
                                    message.nodeCount = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.nodeCount.push(reader.int32());
                                } else
                                    message.nodeCount.push(reader.int32());
                                break;
                            }
                        case 9: {
                                if (!(message.fileCount && message.fileCount.length))
                                    message.fileCount = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.fileCount.push(reader.int32());
                                } else
                                    message.fileCount.push(reader.int32());
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a ContainerColumns message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.ContainerColumns} ContainerColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                ContainerColumns.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a ContainerColumns message.
                 * @function verify
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                ContainerColumns.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.id != null && Object.hasOwnProperty.call(message, "id")) {
                        if (!Array.isArray(message.id))
                            return "id: array expected";
                        for (let i = 0; i < message.id.length; ++i)
                            if (!$util.isString(message.id[i]))
                                return "id: string[] expected";
                    }
                    if (message.x != null && Object.hasOwnProperty.call(message, "x")) {
                        if (!Array.isArray(message.x))
                            return "x: array expected";
                        for (let i = 0; i < message.x.length; ++i)
                            if (typeof message.x[i] !== "number")
                                return "x: number[] expected";
                    }
                    if (message.y != null && Object.hasOwnProperty.call(message, "y")) {
                        if (!Array.isArray(message.y))
                            return "y: array expected";
                        for (let i = 0; i < message.y.length; ++i)
                            if (typeof message.y[i] !== "number")
                                return "y: number[] expected";
                    }
                    if (message.w != null && Object.hasOwnProperty.call(message, "w")) {
                        if (!Array.isArray(message.w))
                            return "w: array expected";
                        for (let i = 0; i < message.w.length; ++i)
                            if (typeof message.w[i] !== "number")
                                return "w: number[] expected";
                    }
                    if (message.h != null && Object.hasOwnProperty.call(message, "h")) {
                        if (!Array.isArray(message.h))
                            return "h: array expected";
                        for (let i = 0; i < message.h.length; ++i)
                            if (typeof message.h[i] !== "number")
                                return "h: number[] expected";
                    }
                    if (message.level != null && Object.hasOwnProperty.call(message, "level")) {
                        if (!Array.isArray(message.level))
                            return "level: array expected";
                        for (let i = 0; i < message.level.length; ++i)
                            if (!$util.isInteger(message.level[i]))
                                return "level: integer[] expected";
                    }
                    if (message.label != null && Object.hasOwnProperty.call(message, "label")) {
                        if (!Array.isArray(message.label))
                            return "label: array expected";
                        for (let i = 0; i < message.label.length; ++i)
                            if (!$util.isString(message.label[i]))
                                return "label: string[] expected";
                    }
                    if (message.nodeCount != null && Object.hasOwnProperty.call(message, "nodeCount")) {
                        if (!Array.isArray(message.nodeCount))
                            return "nodeCount: array expected";
                        for (let i = 0; i < message.nodeCount.length; ++i)
                            if (!$util.isInteger(message.nodeCount[i]))
                                return "nodeCount: integer[] expected";
                    }
                    if (message.fileCount != null && Object.hasOwnProperty.call(message, "fileCount")) {
                        if (!Array.isArray(message.fileCount))
                            return "fileCount: array expected";
                        for (let i = 0; i < message.fileCount.length; ++i)
                            if (!$util.isInteger(message.fileCount[i]))
                                return "fileCount: integer[] expected";
                    }
                    return null;
                };

                /**
                 * Creates a ContainerColumns message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.ContainerColumns} ContainerColumns
                 */
                ContainerColumns.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.ContainerColumns)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.ContainerColumns: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.ContainerColumns();
                    if (object.id) {
                        if (!Array.isArray(object.id))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.id: array expected");
                        message.id = [];
                        for (let i = 0; i < object.id.length; ++i)
                            message.id[i] = String(object.id[i]);
                    }
                    if (object.x) {
                        if (!Array.isArray(object.x))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.x: array expected");
                        message.x = [];
                        for (let i = 0; i < object.x.length; ++i)
                            message.x[i] = Number(object.x[i]);
                    }
                    if (object.y) {
                        if (!Array.isArray(object.y))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.y: array expected");
                        message.y = [];
                        for (let i = 0; i < object.y.length; ++i)
                            message.y[i] = Number(object.y[i]);
                    }
                    if (object.w) {
                        if (!Array.isArray(object.w))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.w: array expected");
                        message.w = [];
                        for (let i = 0; i < object.w.length; ++i)
                            message.w[i] = Number(object.w[i]);
                    }
                    if (object.h) {
                        if (!Array.isArray(object.h))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.h: array expected");
                        message.h = [];
                        for (let i = 0; i < object.h.length; ++i)
                            message.h[i] = Number(object.h[i]);
                    }
                    if (object.level) {
                        if (!Array.isArray(object.level))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.level: array expected");
                        message.level = [];
                        for (let i = 0; i < object.level.length; ++i)
                            message.level[i] = object.level[i] | 0;
                    }
                    if (object.label) {
                        if (!Array.isArray(object.label))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.label: array expected");
                        message.label = [];
                        for (let i = 0; i < object.label.length; ++i)
                            message.label[i] = String(object.label[i]);
                    }
                    if (object.nodeCount) {
                        if (!Array.isArray(object.nodeCount))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.nodeCount: array expected");
                        message.nodeCount = [];
                        for (let i = 0; i < object.nodeCount.length; ++i)
                            message.nodeCount[i] = object.nodeCount[i] | 0;
                    }
                    if (object.fileCount) {
                        if (!Array.isArray(object.fileCount))
                            throw TypeError(".codescalpel.map.v1.ContainerColumns.fileCount: array expected");
                        message.fileCount = [];
                        for (let i = 0; i < object.fileCount.length; ++i)
                            message.fileCount[i] = object.fileCount[i] | 0;
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a ContainerColumns message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {codescalpel.map.v1.ContainerColumns} message ContainerColumns
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                ContainerColumns.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.id = [];
                        object.x = [];
                        object.y = [];
                        object.w = [];
                        object.h = [];
                        object.level = [];
                        object.label = [];
                        object.nodeCount = [];
                        object.fileCount = [];
                    }
                    if (message.id && message.id.length) {
                        object.id = [];
                        for (let j = 0; j < message.id.length; ++j)
                            object.id[j] = message.id[j];
                    }
                    if (message.x && message.x.length) {
                        object.x = [];
                        for (let j = 0; j < message.x.length; ++j)
                            object.x[j] = options.json && !isFinite(message.x[j]) ? String(message.x[j]) : message.x[j];
                    }
                    if (message.y && message.y.length) {
                        object.y = [];
                        for (let j = 0; j < message.y.length; ++j)
                            object.y[j] = options.json && !isFinite(message.y[j]) ? String(message.y[j]) : message.y[j];
                    }
                    if (message.w && message.w.length) {
                        object.w = [];
                        for (let j = 0; j < message.w.length; ++j)
                            object.w[j] = options.json && !isFinite(message.w[j]) ? String(message.w[j]) : message.w[j];
                    }
                    if (message.h && message.h.length) {
                        object.h = [];
                        for (let j = 0; j < message.h.length; ++j)
                            object.h[j] = options.json && !isFinite(message.h[j]) ? String(message.h[j]) : message.h[j];
                    }
                    if (message.level && message.level.length) {
                        object.level = [];
                        for (let j = 0; j < message.level.length; ++j)
                            object.level[j] = message.level[j];
                    }
                    if (message.label && message.label.length) {
                        object.label = [];
                        for (let j = 0; j < message.label.length; ++j)
                            object.label[j] = message.label[j];
                    }
                    if (message.nodeCount && message.nodeCount.length) {
                        object.nodeCount = [];
                        for (let j = 0; j < message.nodeCount.length; ++j)
                            object.nodeCount[j] = message.nodeCount[j];
                    }
                    if (message.fileCount && message.fileCount.length) {
                        object.fileCount = [];
                        for (let j = 0; j < message.fileCount.length; ++j)
                            object.fileCount[j] = message.fileCount[j];
                    }
                    return object;
                };

                /**
                 * Converts this ContainerColumns to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                ContainerColumns.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for ContainerColumns
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.ContainerColumns
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                ContainerColumns.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.ContainerColumns";
                };

                return ContainerColumns;
            })();

            v1.LowClarityLayer = (function() {

                /**
                 * Properties of a LowClarityLayer.
                 * @memberof codescalpel.map.v1
                 * @interface ILowClarityLayer
                 * @property {codescalpel.map.v1.IContainerColumns|null} [containers] LowClarityLayer containers
                 * @property {codescalpel.map.v1.IEdgeColumns|null} [edges] LowClarityLayer edges
                 */

                /**
                 * Constructs a new LowClarityLayer.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a LowClarityLayer.
                 * @implements ILowClarityLayer
                 * @constructor
                 * @param {codescalpel.map.v1.ILowClarityLayer=} [properties] Properties to set
                 */
                function LowClarityLayer(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * LowClarityLayer containers.
                 * @member {codescalpel.map.v1.IContainerColumns|null|undefined} containers
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.containers = null;

                /**
                 * LowClarityLayer edges.
                 * @member {codescalpel.map.v1.IEdgeColumns|null|undefined} edges
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.edges = null;

                /**
                 * Creates a new LowClarityLayer instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {codescalpel.map.v1.ILowClarityLayer=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.LowClarityLayer} LowClarityLayer instance
                 */
                LowClarityLayer.create = function create(properties) {
                    return new LowClarityLayer(properties);
                };

                /**
                 * Encodes the specified LowClarityLayer message. Does not implicitly {@link codescalpel.map.v1.LowClarityLayer.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {codescalpel.map.v1.ILowClarityLayer} message LowClarityLayer message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                LowClarityLayer.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.containers != null && Object.hasOwnProperty.call(message, "containers"))
                        $root.codescalpel.map.v1.ContainerColumns.encode(message.containers, writer.uint32(/* id 1, wireType 2 =*/10).fork(), q + 1).ldelim();
                    if (message.edges != null && Object.hasOwnProperty.call(message, "edges"))
                        $root.codescalpel.map.v1.EdgeColumns.encode(message.edges, writer.uint32(/* id 2, wireType 2 =*/18).fork(), q + 1).ldelim();
                    return writer;
                };

                /**
                 * Encodes the specified LowClarityLayer message, length delimited. Does not implicitly {@link codescalpel.map.v1.LowClarityLayer.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {codescalpel.map.v1.ILowClarityLayer} message LowClarityLayer message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                LowClarityLayer.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a LowClarityLayer message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.LowClarityLayer} LowClarityLayer
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                LowClarityLayer.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.LowClarityLayer();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.containers = $root.codescalpel.map.v1.ContainerColumns.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 2: {
                                message.edges = $root.codescalpel.map.v1.EdgeColumns.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a LowClarityLayer message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.LowClarityLayer} LowClarityLayer
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                LowClarityLayer.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a LowClarityLayer message.
                 * @function verify
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                LowClarityLayer.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.containers != null && Object.hasOwnProperty.call(message, "containers")) {
                        let error = $root.codescalpel.map.v1.ContainerColumns.verify(message.containers, long + 1);
                        if (error)
                            return "containers." + error;
                    }
                    if (message.edges != null && Object.hasOwnProperty.call(message, "edges")) {
                        let error = $root.codescalpel.map.v1.EdgeColumns.verify(message.edges, long + 1);
                        if (error)
                            return "edges." + error;
                    }
                    return null;
                };

                /**
                 * Creates a LowClarityLayer message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.LowClarityLayer} LowClarityLayer
                 */
                LowClarityLayer.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.LowClarityLayer)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.LowClarityLayer: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.LowClarityLayer();
                    if (object.containers != null) {
                        if (!$util.isObject(object.containers))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.containers: object expected");
                        message.containers = $root.codescalpel.map.v1.ContainerColumns.fromObject(object.containers, long + 1);
                    }
                    if (object.edges != null) {
                        if (!$util.isObject(object.edges))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.edges: object expected");
                        message.edges = $root.codescalpel.map.v1.EdgeColumns.fromObject(object.edges, long + 1);
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a LowClarityLayer message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {codescalpel.map.v1.LowClarityLayer} message LowClarityLayer
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                LowClarityLayer.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.containers = null;
                        object.edges = null;
                    }
                    if (message.containers != null && Object.hasOwnProperty.call(message, "containers"))
                        object.containers = $root.codescalpel.map.v1.ContainerColumns.toObject(message.containers, options, q + 1);
                    if (message.edges != null && Object.hasOwnProperty.call(message, "edges"))
                        object.edges = $root.codescalpel.map.v1.EdgeColumns.toObject(message.edges, options, q + 1);
                    return object;
                };

                /**
                 * Converts this LowClarityLayer to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                LowClarityLayer.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for LowClarityLayer
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                LowClarityLayer.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.LowClarityLayer";
                };

                return LowClarityLayer;
            })();

            v1.CellIndex = (function() {

                /**
                 * Properties of a CellIndex.
                 * @memberof codescalpel.map.v1
                 * @interface ICellIndex
                 * @property {number|null} [lod] CellIndex lod
                 * @property {Array.<number>|null} [cellX] CellIndex cellX
                 * @property {Array.<number>|null} [cellY] CellIndex cellY
                 */

                /**
                 * Constructs a new CellIndex.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a CellIndex.
                 * @implements ICellIndex
                 * @constructor
                 * @param {codescalpel.map.v1.ICellIndex=} [properties] Properties to set
                 */
                function CellIndex(properties) {
                    this.cellX = [];
                    this.cellY = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * CellIndex lod.
                 * @member {number} lod
                 * @memberof codescalpel.map.v1.CellIndex
                 * @instance
                 */
                CellIndex.prototype.lod = 0;

                /**
                 * CellIndex cellX.
                 * @member {Array.<number>} cellX
                 * @memberof codescalpel.map.v1.CellIndex
                 * @instance
                 */
                CellIndex.prototype.cellX = $util.emptyArray;

                /**
                 * CellIndex cellY.
                 * @member {Array.<number>} cellY
                 * @memberof codescalpel.map.v1.CellIndex
                 * @instance
                 */
                CellIndex.prototype.cellY = $util.emptyArray;

                /**
                 * Creates a new CellIndex instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {codescalpel.map.v1.ICellIndex=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.CellIndex} CellIndex instance
                 */
                CellIndex.create = function create(properties) {
                    return new CellIndex(properties);
                };

                /**
                 * Encodes the specified CellIndex message. Does not implicitly {@link codescalpel.map.v1.CellIndex.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {codescalpel.map.v1.ICellIndex} message CellIndex message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                CellIndex.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.lod != null && Object.hasOwnProperty.call(message, "lod"))
                        writer.uint32(/* id 1, wireType 0 =*/8).int32(message.lod);
                    if (message.cellX != null && message.cellX.length) {
                        writer.uint32(/* id 2, wireType 2 =*/18).fork();
                        for (let i = 0; i < message.cellX.length; ++i)
                            writer.int32(message.cellX[i]);
                        writer.ldelim();
                    }
                    if (message.cellY != null && message.cellY.length) {
                        writer.uint32(/* id 3, wireType 2 =*/26).fork();
                        for (let i = 0; i < message.cellY.length; ++i)
                            writer.int32(message.cellY[i]);
                        writer.ldelim();
                    }
                    return writer;
                };

                /**
                 * Encodes the specified CellIndex message, length delimited. Does not implicitly {@link codescalpel.map.v1.CellIndex.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {codescalpel.map.v1.ICellIndex} message CellIndex message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                CellIndex.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a CellIndex message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.CellIndex} CellIndex
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                CellIndex.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.CellIndex();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.lod = reader.int32();
                                break;
                            }
                        case 2: {
                                if (!(message.cellX && message.cellX.length))
                                    message.cellX = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.cellX.push(reader.int32());
                                } else
                                    message.cellX.push(reader.int32());
                                break;
                            }
                        case 3: {
                                if (!(message.cellY && message.cellY.length))
                                    message.cellY = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.cellY.push(reader.int32());
                                } else
                                    message.cellY.push(reader.int32());
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a CellIndex message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.CellIndex} CellIndex
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                CellIndex.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a CellIndex message.
                 * @function verify
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                CellIndex.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.lod != null && Object.hasOwnProperty.call(message, "lod"))
                        if (!$util.isInteger(message.lod))
                            return "lod: integer expected";
                    if (message.cellX != null && Object.hasOwnProperty.call(message, "cellX")) {
                        if (!Array.isArray(message.cellX))
                            return "cellX: array expected";
                        for (let i = 0; i < message.cellX.length; ++i)
                            if (!$util.isInteger(message.cellX[i]))
                                return "cellX: integer[] expected";
                    }
                    if (message.cellY != null && Object.hasOwnProperty.call(message, "cellY")) {
                        if (!Array.isArray(message.cellY))
                            return "cellY: array expected";
                        for (let i = 0; i < message.cellY.length; ++i)
                            if (!$util.isInteger(message.cellY[i]))
                                return "cellY: integer[] expected";
                    }
                    return null;
                };

                /**
                 * Creates a CellIndex message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.CellIndex} CellIndex
                 */
                CellIndex.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.CellIndex)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.CellIndex: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.CellIndex();
                    if (object.lod != null)
                        message.lod = object.lod | 0;
                    if (object.cellX) {
                        if (!Array.isArray(object.cellX))
                            throw TypeError(".codescalpel.map.v1.CellIndex.cellX: array expected");
                        message.cellX = [];
                        for (let i = 0; i < object.cellX.length; ++i)
                            message.cellX[i] = object.cellX[i] | 0;
                    }
                    if (object.cellY) {
                        if (!Array.isArray(object.cellY))
                            throw TypeError(".codescalpel.map.v1.CellIndex.cellY: array expected");
                        message.cellY = [];
                        for (let i = 0; i < object.cellY.length; ++i)
                            message.cellY[i] = object.cellY[i] | 0;
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a CellIndex message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {codescalpel.map.v1.CellIndex} message CellIndex
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                CellIndex.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.cellX = [];
                        object.cellY = [];
                    }
                    if (options.defaults)
                        object.lod = 0;
                    if (message.lod != null && Object.hasOwnProperty.call(message, "lod"))
                        object.lod = message.lod;
                    if (message.cellX && message.cellX.length) {
                        object.cellX = [];
                        for (let j = 0; j < message.cellX.length; ++j)
                            object.cellX[j] = message.cellX[j];
                    }
                    if (message.cellY && message.cellY.length) {
                        object.cellY = [];
                        for (let j = 0; j < message.cellY.length; ++j)
                            object.cellY[j] = message.cellY[j];
                    }
                    return object;
                };

                /**
                 * Converts this CellIndex to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.CellIndex
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                CellIndex.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for CellIndex
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.CellIndex
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                CellIndex.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.CellIndex";
                };

                return CellIndex;
            })();

            v1.LabelSet = (function() {

                /**
                 * Properties of a LabelSet.
                 * @memberof codescalpel.map.v1
                 * @interface ILabelSet
                 * @property {Array.<number>|null} [x] LabelSet x
                 * @property {Array.<number>|null} [y] LabelSet y
                 * @property {Array.<string>|null} [text] LabelSet text
                 * @property {Array.<number>|null} [importance] LabelSet importance
                 * @property {Array.<number>|null} [minLod] LabelSet minLod
                 * @property {Array.<number>|null} [kind] LabelSet kind
                 */

                /**
                 * Constructs a new LabelSet.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a LabelSet.
                 * @implements ILabelSet
                 * @constructor
                 * @param {codescalpel.map.v1.ILabelSet=} [properties] Properties to set
                 */
                function LabelSet(properties) {
                    this.x = [];
                    this.y = [];
                    this.text = [];
                    this.importance = [];
                    this.minLod = [];
                    this.kind = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * LabelSet x.
                 * @member {Array.<number>} x
                 * @memberof codescalpel.map.v1.LabelSet
                 * @instance
                 */
                LabelSet.prototype.x = $util.emptyArray;

                /**
                 * LabelSet y.
                 * @member {Array.<number>} y
                 * @memberof codescalpel.map.v1.LabelSet
                 * @instance
                 */
                LabelSet.prototype.y = $util.emptyArray;

                /**
                 * LabelSet text.
                 * @member {Array.<string>} text
                 * @memberof codescalpel.map.v1.LabelSet
                 * @instance
                 */
                LabelSet.prototype.text = $util.emptyArray;

                /**
                 * LabelSet importance.
                 * @member {Array.<number>} importance
                 * @memberof codescalpel.map.v1.LabelSet
                 * @instance
                 */
                LabelSet.prototype.importance = $util.emptyArray;

                /**
                 * LabelSet minLod.
                 * @member {Array.<number>} minLod
                 * @memberof codescalpel.map.v1.LabelSet
                 * @instance
                 */
                LabelSet.prototype.minLod = $util.emptyArray;

                /**
                 * LabelSet kind.
                 * @member {Array.<number>} kind
                 * @memberof codescalpel.map.v1.LabelSet
                 * @instance
                 */
                LabelSet.prototype.kind = $util.emptyArray;

                /**
                 * Creates a new LabelSet instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {codescalpel.map.v1.ILabelSet=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.LabelSet} LabelSet instance
                 */
                LabelSet.create = function create(properties) {
                    return new LabelSet(properties);
                };

                /**
                 * Encodes the specified LabelSet message. Does not implicitly {@link codescalpel.map.v1.LabelSet.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {codescalpel.map.v1.ILabelSet} message LabelSet message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                LabelSet.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.x != null && message.x.length) {
                        writer.uint32(/* id 1, wireType 2 =*/10).fork();
                        for (let i = 0; i < message.x.length; ++i)
                            writer.double(message.x[i]);
                        writer.ldelim();
                    }
                    if (message.y != null && message.y.length) {
                        writer.uint32(/* id 2, wireType 2 =*/18).fork();
                        for (let i = 0; i < message.y.length; ++i)
                            writer.double(message.y[i]);
                        writer.ldelim();
                    }
                    if (message.text != null && message.text.length)
                        for (let i = 0; i < message.text.length; ++i)
                            writer.uint32(/* id 3, wireType 2 =*/26).string(message.text[i]);
                    if (message.importance != null && message.importance.length) {
                        writer.uint32(/* id 4, wireType 2 =*/34).fork();
                        for (let i = 0; i < message.importance.length; ++i)
                            writer.int32(message.importance[i]);
                        writer.ldelim();
                    }
                    if (message.minLod != null && message.minLod.length) {
                        writer.uint32(/* id 5, wireType 2 =*/42).fork();
                        for (let i = 0; i < message.minLod.length; ++i)
                            writer.int32(message.minLod[i]);
                        writer.ldelim();
                    }
                    if (message.kind != null && message.kind.length) {
                        writer.uint32(/* id 6, wireType 2 =*/50).fork();
                        for (let i = 0; i < message.kind.length; ++i)
                            writer.int32(message.kind[i]);
                        writer.ldelim();
                    }
                    return writer;
                };

                /**
                 * Encodes the specified LabelSet message, length delimited. Does not implicitly {@link codescalpel.map.v1.LabelSet.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {codescalpel.map.v1.ILabelSet} message LabelSet message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                LabelSet.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a LabelSet message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.LabelSet} LabelSet
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                LabelSet.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.LabelSet();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                if (!(message.x && message.x.length))
                                    message.x = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.x.push(reader.double());
                                } else
                                    message.x.push(reader.double());
                                break;
                            }
                        case 2: {
                                if (!(message.y && message.y.length))
                                    message.y = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.y.push(reader.double());
                                } else
                                    message.y.push(reader.double());
                                break;
                            }
                        case 3: {
                                if (!(message.text && message.text.length))
                                    message.text = [];
                                message.text.push(reader.string());
                                break;
                            }
                        case 4: {
                                if (!(message.importance && message.importance.length))
                                    message.importance = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.importance.push(reader.int32());
                                } else
                                    message.importance.push(reader.int32());
                                break;
                            }
                        case 5: {
                                if (!(message.minLod && message.minLod.length))
                                    message.minLod = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.minLod.push(reader.int32());
                                } else
                                    message.minLod.push(reader.int32());
                                break;
                            }
                        case 6: {
                                if (!(message.kind && message.kind.length))
                                    message.kind = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.kind.push(reader.int32());
                                } else
                                    message.kind.push(reader.int32());
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a LabelSet message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.LabelSet} LabelSet
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                LabelSet.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a LabelSet message.
                 * @function verify
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                LabelSet.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.x != null && Object.hasOwnProperty.call(message, "x")) {
                        if (!Array.isArray(message.x))
                            return "x: array expected";
                        for (let i = 0; i < message.x.length; ++i)
                            if (typeof message.x[i] !== "number")
                                return "x: number[] expected";
                    }
                    if (message.y != null && Object.hasOwnProperty.call(message, "y")) {
                        if (!Array.isArray(message.y))
                            return "y: array expected";
                        for (let i = 0; i < message.y.length; ++i)
                            if (typeof message.y[i] !== "number")
                                return "y: number[] expected";
                    }
                    if (message.text != null && Object.hasOwnProperty.call(message, "text")) {
                        if (!Array.isArray(message.text))
                            return "text: array expected";
                        for (let i = 0; i < message.text.length; ++i)
                            if (!$util.isString(message.text[i]))
                                return "text: string[] expected";
                    }
                    if (message.importance != null && Object.hasOwnProperty.call(message, "importance")) {
                        if (!Array.isArray(message.importance))
                            return "importance: array expected";
                        for (let i = 0; i < message.importance.length; ++i)
                            if (!$util.isInteger(message.importance[i]))
                                return "importance: integer[] expected";
                    }
                    if (message.minLod != null && Object.hasOwnProperty.call(message, "minLod")) {
                        if (!Array.isArray(message.minLod))
                            return "minLod: array expected";
                        for (let i = 0; i < message.minLod.length; ++i)
                            if (!$util.isInteger(message.minLod[i]))
                                return "minLod: integer[] expected";
                    }
                    if (message.kind != null && Object.hasOwnProperty.call(message, "kind")) {
                        if (!Array.isArray(message.kind))
                            return "kind: array expected";
                        for (let i = 0; i < message.kind.length; ++i)
                            if (!$util.isInteger(message.kind[i]))
                                return "kind: integer[] expected";
                    }
                    return null;
                };

                /**
                 * Creates a LabelSet message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.LabelSet} LabelSet
                 */
                LabelSet.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.LabelSet)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.LabelSet: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.LabelSet();
                    if (object.x) {
                        if (!Array.isArray(object.x))
                            throw TypeError(".codescalpel.map.v1.LabelSet.x: array expected");
                        message.x = [];
                        for (let i = 0; i < object.x.length; ++i)
                            message.x[i] = Number(object.x[i]);
                    }
                    if (object.y) {
                        if (!Array.isArray(object.y))
                            throw TypeError(".codescalpel.map.v1.LabelSet.y: array expected");
                        message.y = [];
                        for (let i = 0; i < object.y.length; ++i)
                            message.y[i] = Number(object.y[i]);
                    }
                    if (object.text) {
                        if (!Array.isArray(object.text))
                            throw TypeError(".codescalpel.map.v1.LabelSet.text: array expected");
                        message.text = [];
                        for (let i = 0; i < object.text.length; ++i)
                            message.text[i] = String(object.text[i]);
                    }
                    if (object.importance) {
                        if (!Array.isArray(object.importance))
                            throw TypeError(".codescalpel.map.v1.LabelSet.importance: array expected");
                        message.importance = [];
                        for (let i = 0; i < object.importance.length; ++i)
                            message.importance[i] = object.importance[i] | 0;
                    }
                    if (object.minLod) {
                        if (!Array.isArray(object.minLod))
                            throw TypeError(".codescalpel.map.v1.LabelSet.minLod: array expected");
                        message.minLod = [];
                        for (let i = 0; i < object.minLod.length; ++i)
                            message.minLod[i] = object.minLod[i] | 0;
                    }
                    if (object.kind) {
                        if (!Array.isArray(object.kind))
                            throw TypeError(".codescalpel.map.v1.LabelSet.kind: array expected");
                        message.kind = [];
                        for (let i = 0; i < object.kind.length; ++i)
                            message.kind[i] = object.kind[i] | 0;
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a LabelSet message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {codescalpel.map.v1.LabelSet} message LabelSet
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                LabelSet.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.x = [];
                        object.y = [];
                        object.text = [];
                        object.importance = [];
                        object.minLod = [];
                        object.kind = [];
                    }
                    if (message.x && message.x.length) {
                        object.x = [];
                        for (let j = 0; j < message.x.length; ++j)
                            object.x[j] = options.json && !isFinite(message.x[j]) ? String(message.x[j]) : message.x[j];
                    }
                    if (message.y && message.y.length) {
                        object.y = [];
                        for (let j = 0; j < message.y.length; ++j)
                            object.y[j] = options.json && !isFinite(message.y[j]) ? String(message.y[j]) : message.y[j];
                    }
                    if (message.text && message.text.length) {
                        object.text = [];
                        for (let j = 0; j < message.text.length; ++j)
                            object.text[j] = message.text[j];
                    }
                    if (message.importance && message.importance.length) {
                        object.importance = [];
                        for (let j = 0; j < message.importance.length; ++j)
                            object.importance[j] = message.importance[j];
                    }
                    if (message.minLod && message.minLod.length) {
                        object.minLod = [];
                        for (let j = 0; j < message.minLod.length; ++j)
                            object.minLod[j] = message.minLod[j];
                    }
                    if (message.kind && message.kind.length) {
                        object.kind = [];
                        for (let j = 0; j < message.kind.length; ++j)
                            object.kind[j] = message.kind[j];
                    }
                    return object;
                };

                /**
                 * Converts this LabelSet to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.LabelSet
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                LabelSet.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for LabelSet
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.LabelSet
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                LabelSet.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.LabelSet";
                };

                return LabelSet;
            })();

            v1.MapManifest = (function() {

                /**
                 * Properties of a MapManifest.
                 * @memberof codescalpel.map.v1
                 * @interface IMapManifest
                 * @property {string|null} [projectId] MapManifest projectId
                 * @property {string|null} [layoutVersion] MapManifest layoutVersion
                 * @property {codescalpel.map.v1.IWorldBounds|null} [bounds] MapManifest bounds
                 * @property {codescalpel.map.v1.ILodThresholds|null} [thresholds] MapManifest thresholds
                 * @property {Array.<number>|null} [lods] MapManifest lods
                 * @property {Object.<string,codescalpel.map.v1.IGridParams>|null} [grids] MapManifest grids
                 * @property {Array.<codescalpel.map.v1.ICellIndex>|null} [cellIndex] MapManifest cellIndex
                 * @property {codescalpel.map.v1.ILowClarityLayer|null} [lowClarity] MapManifest lowClarity
                 * @property {codescalpel.map.v1.ILabelSet|null} [communityLabels] MapManifest communityLabels
                 * @property {number|null} [nodeCount] MapManifest nodeCount
                 * @property {number|null} [fileCount] MapManifest fileCount
                 * @property {number|null} [communityCount] MapManifest communityCount
                 */

                /**
                 * Constructs a new MapManifest.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a MapManifest.
                 * @implements IMapManifest
                 * @constructor
                 * @param {codescalpel.map.v1.IMapManifest=} [properties] Properties to set
                 */
                function MapManifest(properties) {
                    this.lods = [];
                    this.grids = {};
                    this.cellIndex = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * MapManifest projectId.
                 * @member {string} projectId
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.projectId = "";

                /**
                 * MapManifest layoutVersion.
                 * @member {string} layoutVersion
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.layoutVersion = "";

                /**
                 * MapManifest bounds.
                 * @member {codescalpel.map.v1.IWorldBounds|null|undefined} bounds
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.bounds = null;

                /**
                 * MapManifest thresholds.
                 * @member {codescalpel.map.v1.ILodThresholds|null|undefined} thresholds
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.thresholds = null;

                /**
                 * MapManifest lods.
                 * @member {Array.<number>} lods
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.lods = $util.emptyArray;

                /**
                 * MapManifest grids.
                 * @member {Object.<string,codescalpel.map.v1.IGridParams>} grids
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.grids = $util.emptyObject;

                /**
                 * MapManifest cellIndex.
                 * @member {Array.<codescalpel.map.v1.ICellIndex>} cellIndex
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.cellIndex = $util.emptyArray;

                /**
                 * MapManifest lowClarity.
                 * @member {codescalpel.map.v1.ILowClarityLayer|null|undefined} lowClarity
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.lowClarity = null;

                /**
                 * MapManifest communityLabels.
                 * @member {codescalpel.map.v1.ILabelSet|null|undefined} communityLabels
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.communityLabels = null;

                /**
                 * MapManifest nodeCount.
                 * @member {number} nodeCount
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.nodeCount = 0;

                /**
                 * MapManifest fileCount.
                 * @member {number} fileCount
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.fileCount = 0;

                /**
                 * MapManifest communityCount.
                 * @member {number} communityCount
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 */
                MapManifest.prototype.communityCount = 0;

                /**
                 * Creates a new MapManifest instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {codescalpel.map.v1.IMapManifest=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.MapManifest} MapManifest instance
                 */
                MapManifest.create = function create(properties) {
                    return new MapManifest(properties);
                };

                /**
                 * Encodes the specified MapManifest message. Does not implicitly {@link codescalpel.map.v1.MapManifest.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {codescalpel.map.v1.IMapManifest} message MapManifest message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                MapManifest.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        writer.uint32(/* id 1, wireType 2 =*/10).string(message.projectId);
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        writer.uint32(/* id 2, wireType 2 =*/18).string(message.layoutVersion);
                    if (message.bounds != null && Object.hasOwnProperty.call(message, "bounds"))
                        $root.codescalpel.map.v1.WorldBounds.encode(message.bounds, writer.uint32(/* id 3, wireType 2 =*/26).fork(), q + 1).ldelim();
                    if (message.thresholds != null && Object.hasOwnProperty.call(message, "thresholds"))
                        $root.codescalpel.map.v1.LodThresholds.encode(message.thresholds, writer.uint32(/* id 4, wireType 2 =*/34).fork(), q + 1).ldelim();
                    if (message.lods != null && message.lods.length) {
                        writer.uint32(/* id 5, wireType 2 =*/42).fork();
                        for (let i = 0; i < message.lods.length; ++i)
                            writer.int32(message.lods[i]);
                        writer.ldelim();
                    }
                    if (message.grids != null && Object.hasOwnProperty.call(message, "grids"))
                        for (let keys = Object.keys(message.grids), i = 0; i < keys.length; ++i) {
                            writer.uint32(/* id 6, wireType 2 =*/50).fork().uint32(/* id 1, wireType 0 =*/8).int32(keys[i]);
                            $root.codescalpel.map.v1.GridParams.encode(message.grids[keys[i]], writer.uint32(/* id 2, wireType 2 =*/18).fork(), q + 1).ldelim().ldelim();
                        }
                    if (message.cellIndex != null && message.cellIndex.length)
                        for (let i = 0; i < message.cellIndex.length; ++i)
                            $root.codescalpel.map.v1.CellIndex.encode(message.cellIndex[i], writer.uint32(/* id 7, wireType 2 =*/58).fork(), q + 1).ldelim();
                    if (message.lowClarity != null && Object.hasOwnProperty.call(message, "lowClarity"))
                        $root.codescalpel.map.v1.LowClarityLayer.encode(message.lowClarity, writer.uint32(/* id 8, wireType 2 =*/66).fork(), q + 1).ldelim();
                    if (message.communityLabels != null && Object.hasOwnProperty.call(message, "communityLabels"))
                        $root.codescalpel.map.v1.LabelSet.encode(message.communityLabels, writer.uint32(/* id 9, wireType 2 =*/74).fork(), q + 1).ldelim();
                    if (message.nodeCount != null && Object.hasOwnProperty.call(message, "nodeCount"))
                        writer.uint32(/* id 10, wireType 0 =*/80).int32(message.nodeCount);
                    if (message.fileCount != null && Object.hasOwnProperty.call(message, "fileCount"))
                        writer.uint32(/* id 11, wireType 0 =*/88).int32(message.fileCount);
                    if (message.communityCount != null && Object.hasOwnProperty.call(message, "communityCount"))
                        writer.uint32(/* id 12, wireType 0 =*/96).int32(message.communityCount);
                    return writer;
                };

                /**
                 * Encodes the specified MapManifest message, length delimited. Does not implicitly {@link codescalpel.map.v1.MapManifest.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {codescalpel.map.v1.IMapManifest} message MapManifest message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                MapManifest.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a MapManifest message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.MapManifest} MapManifest
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                MapManifest.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.MapManifest(), key, value;
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.projectId = reader.string();
                                break;
                            }
                        case 2: {
                                message.layoutVersion = reader.string();
                                break;
                            }
                        case 3: {
                                message.bounds = $root.codescalpel.map.v1.WorldBounds.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 4: {
                                message.thresholds = $root.codescalpel.map.v1.LodThresholds.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 5: {
                                if (!(message.lods && message.lods.length))
                                    message.lods = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.lods.push(reader.int32());
                                } else
                                    message.lods.push(reader.int32());
                                break;
                            }
                        case 6: {
                                if (message.grids === $util.emptyObject)
                                    message.grids = {};
                                let end2 = reader.uint32() + reader.pos;
                                key = 0;
                                value = null;
                                while (reader.pos < end2) {
                                    let tag2 = reader.uint32();
                                    switch (tag2 >>> 3) {
                                    case 1:
                                        key = reader.int32();
                                        break;
                                    case 2:
                                        value = $root.codescalpel.map.v1.GridParams.decode(reader, reader.uint32(), undefined, long + 1);
                                        break;
                                    default:
                                        reader.skipType(tag2 & 7, long);
                                        break;
                                    }
                                }
                                message.grids[key] = value;
                                break;
                            }
                        case 7: {
                                if (!(message.cellIndex && message.cellIndex.length))
                                    message.cellIndex = [];
                                message.cellIndex.push($root.codescalpel.map.v1.CellIndex.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 8: {
                                message.lowClarity = $root.codescalpel.map.v1.LowClarityLayer.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 9: {
                                message.communityLabels = $root.codescalpel.map.v1.LabelSet.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 10: {
                                message.nodeCount = reader.int32();
                                break;
                            }
                        case 11: {
                                message.fileCount = reader.int32();
                                break;
                            }
                        case 12: {
                                message.communityCount = reader.int32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a MapManifest message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.MapManifest} MapManifest
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                MapManifest.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a MapManifest message.
                 * @function verify
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                MapManifest.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        if (!$util.isString(message.projectId))
                            return "projectId: string expected";
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        if (!$util.isString(message.layoutVersion))
                            return "layoutVersion: string expected";
                    if (message.bounds != null && Object.hasOwnProperty.call(message, "bounds")) {
                        let error = $root.codescalpel.map.v1.WorldBounds.verify(message.bounds, long + 1);
                        if (error)
                            return "bounds." + error;
                    }
                    if (message.thresholds != null && Object.hasOwnProperty.call(message, "thresholds")) {
                        let error = $root.codescalpel.map.v1.LodThresholds.verify(message.thresholds, long + 1);
                        if (error)
                            return "thresholds." + error;
                    }
                    if (message.lods != null && Object.hasOwnProperty.call(message, "lods")) {
                        if (!Array.isArray(message.lods))
                            return "lods: array expected";
                        for (let i = 0; i < message.lods.length; ++i)
                            if (!$util.isInteger(message.lods[i]))
                                return "lods: integer[] expected";
                    }
                    if (message.grids != null && Object.hasOwnProperty.call(message, "grids")) {
                        if (!$util.isObject(message.grids))
                            return "grids: object expected";
                        let key = Object.keys(message.grids);
                        for (let i = 0; i < key.length; ++i) {
                            if (!$util.key32Re.test(key[i]))
                                return "grids: integer key{k:int32} expected";
                            {
                                let error = $root.codescalpel.map.v1.GridParams.verify(message.grids[key[i]], long + 1);
                                if (error)
                                    return "grids." + error;
                            }
                        }
                    }
                    if (message.cellIndex != null && Object.hasOwnProperty.call(message, "cellIndex")) {
                        if (!Array.isArray(message.cellIndex))
                            return "cellIndex: array expected";
                        for (let i = 0; i < message.cellIndex.length; ++i) {
                            let error = $root.codescalpel.map.v1.CellIndex.verify(message.cellIndex[i], long + 1);
                            if (error)
                                return "cellIndex." + error;
                        }
                    }
                    if (message.lowClarity != null && Object.hasOwnProperty.call(message, "lowClarity")) {
                        let error = $root.codescalpel.map.v1.LowClarityLayer.verify(message.lowClarity, long + 1);
                        if (error)
                            return "lowClarity." + error;
                    }
                    if (message.communityLabels != null && Object.hasOwnProperty.call(message, "communityLabels")) {
                        let error = $root.codescalpel.map.v1.LabelSet.verify(message.communityLabels, long + 1);
                        if (error)
                            return "communityLabels." + error;
                    }
                    if (message.nodeCount != null && Object.hasOwnProperty.call(message, "nodeCount"))
                        if (!$util.isInteger(message.nodeCount))
                            return "nodeCount: integer expected";
                    if (message.fileCount != null && Object.hasOwnProperty.call(message, "fileCount"))
                        if (!$util.isInteger(message.fileCount))
                            return "fileCount: integer expected";
                    if (message.communityCount != null && Object.hasOwnProperty.call(message, "communityCount"))
                        if (!$util.isInteger(message.communityCount))
                            return "communityCount: integer expected";
                    return null;
                };

                /**
                 * Creates a MapManifest message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.MapManifest} MapManifest
                 */
                MapManifest.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.MapManifest)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.MapManifest: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.MapManifest();
                    if (object.projectId != null)
                        message.projectId = String(object.projectId);
                    if (object.layoutVersion != null)
                        message.layoutVersion = String(object.layoutVersion);
                    if (object.bounds != null) {
                        if (!$util.isObject(object.bounds))
                            throw TypeError(".codescalpel.map.v1.MapManifest.bounds: object expected");
                        message.bounds = $root.codescalpel.map.v1.WorldBounds.fromObject(object.bounds, long + 1);
                    }
                    if (object.thresholds != null) {
                        if (!$util.isObject(object.thresholds))
                            throw TypeError(".codescalpel.map.v1.MapManifest.thresholds: object expected");
                        message.thresholds = $root.codescalpel.map.v1.LodThresholds.fromObject(object.thresholds, long + 1);
                    }
                    if (object.lods) {
                        if (!Array.isArray(object.lods))
                            throw TypeError(".codescalpel.map.v1.MapManifest.lods: array expected");
                        message.lods = [];
                        for (let i = 0; i < object.lods.length; ++i)
                            message.lods[i] = object.lods[i] | 0;
                    }
                    if (object.grids) {
                        if (!$util.isObject(object.grids))
                            throw TypeError(".codescalpel.map.v1.MapManifest.grids: object expected");
                        message.grids = {};
                        for (let keys = Object.keys(object.grids), i = 0; i < keys.length; ++i) {
                            if (keys[i] === "__proto__")
                                $util.makeProp(message.grids, keys[i]);
                            if (!$util.isObject(object.grids[keys[i]]))
                                throw TypeError(".codescalpel.map.v1.MapManifest.grids: object expected");
                            message.grids[keys[i]] = $root.codescalpel.map.v1.GridParams.fromObject(object.grids[keys[i]], long + 1);
                        }
                    }
                    if (object.cellIndex) {
                        if (!Array.isArray(object.cellIndex))
                            throw TypeError(".codescalpel.map.v1.MapManifest.cellIndex: array expected");
                        message.cellIndex = [];
                        for (let i = 0; i < object.cellIndex.length; ++i) {
                            if (!$util.isObject(object.cellIndex[i]))
                                throw TypeError(".codescalpel.map.v1.MapManifest.cellIndex: object expected");
                            message.cellIndex[i] = $root.codescalpel.map.v1.CellIndex.fromObject(object.cellIndex[i], long + 1);
                        }
                    }
                    if (object.lowClarity != null) {
                        if (!$util.isObject(object.lowClarity))
                            throw TypeError(".codescalpel.map.v1.MapManifest.lowClarity: object expected");
                        message.lowClarity = $root.codescalpel.map.v1.LowClarityLayer.fromObject(object.lowClarity, long + 1);
                    }
                    if (object.communityLabels != null) {
                        if (!$util.isObject(object.communityLabels))
                            throw TypeError(".codescalpel.map.v1.MapManifest.communityLabels: object expected");
                        message.communityLabels = $root.codescalpel.map.v1.LabelSet.fromObject(object.communityLabels, long + 1);
                    }
                    if (object.nodeCount != null)
                        message.nodeCount = object.nodeCount | 0;
                    if (object.fileCount != null)
                        message.fileCount = object.fileCount | 0;
                    if (object.communityCount != null)
                        message.communityCount = object.communityCount | 0;
                    return message;
                };

                /**
                 * Creates a plain object from a MapManifest message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {codescalpel.map.v1.MapManifest} message MapManifest
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                MapManifest.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.lods = [];
                        object.cellIndex = [];
                    }
                    if (options.objects || options.defaults)
                        object.grids = {};
                    if (options.defaults) {
                        object.projectId = "";
                        object.layoutVersion = "";
                        object.bounds = null;
                        object.thresholds = null;
                        object.lowClarity = null;
                        object.communityLabels = null;
                        object.nodeCount = 0;
                        object.fileCount = 0;
                        object.communityCount = 0;
                    }
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        object.projectId = message.projectId;
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        object.layoutVersion = message.layoutVersion;
                    if (message.bounds != null && Object.hasOwnProperty.call(message, "bounds"))
                        object.bounds = $root.codescalpel.map.v1.WorldBounds.toObject(message.bounds, options, q + 1);
                    if (message.thresholds != null && Object.hasOwnProperty.call(message, "thresholds"))
                        object.thresholds = $root.codescalpel.map.v1.LodThresholds.toObject(message.thresholds, options, q + 1);
                    if (message.lods && message.lods.length) {
                        object.lods = [];
                        for (let j = 0; j < message.lods.length; ++j)
                            object.lods[j] = message.lods[j];
                    }
                    let keys2;
                    if (message.grids && (keys2 = Object.keys(message.grids)).length) {
                        object.grids = {};
                        for (let j = 0; j < keys2.length; ++j) {
                            if (keys2[j] === "__proto__")
                                $util.makeProp(object.grids, keys2[j]);
                            object.grids[keys2[j]] = $root.codescalpel.map.v1.GridParams.toObject(message.grids[keys2[j]], options, q + 1);
                        }
                    }
                    if (message.cellIndex && message.cellIndex.length) {
                        object.cellIndex = [];
                        for (let j = 0; j < message.cellIndex.length; ++j)
                            object.cellIndex[j] = $root.codescalpel.map.v1.CellIndex.toObject(message.cellIndex[j], options, q + 1);
                    }
                    if (message.lowClarity != null && Object.hasOwnProperty.call(message, "lowClarity"))
                        object.lowClarity = $root.codescalpel.map.v1.LowClarityLayer.toObject(message.lowClarity, options, q + 1);
                    if (message.communityLabels != null && Object.hasOwnProperty.call(message, "communityLabels"))
                        object.communityLabels = $root.codescalpel.map.v1.LabelSet.toObject(message.communityLabels, options, q + 1);
                    if (message.nodeCount != null && Object.hasOwnProperty.call(message, "nodeCount"))
                        object.nodeCount = message.nodeCount;
                    if (message.fileCount != null && Object.hasOwnProperty.call(message, "fileCount"))
                        object.fileCount = message.fileCount;
                    if (message.communityCount != null && Object.hasOwnProperty.call(message, "communityCount"))
                        object.communityCount = message.communityCount;
                    return object;
                };

                /**
                 * Converts this MapManifest to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.MapManifest
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                MapManifest.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for MapManifest
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.MapManifest
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                MapManifest.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.MapManifest";
                };

                return MapManifest;
            })();

            v1.MapTileBatch = (function() {

                /**
                 * Properties of a MapTileBatch.
                 * @memberof codescalpel.map.v1
                 * @interface IMapTileBatch
                 * @property {string|null} [projectId] MapTileBatch projectId
                 * @property {string|null} [layoutVersion] MapTileBatch layoutVersion
                 * @property {Array.<codescalpel.map.v1.IMapTile>|null} [tiles] MapTileBatch tiles
                 */

                /**
                 * Constructs a new MapTileBatch.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a MapTileBatch.
                 * @implements IMapTileBatch
                 * @constructor
                 * @param {codescalpel.map.v1.IMapTileBatch=} [properties] Properties to set
                 */
                function MapTileBatch(properties) {
                    this.tiles = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * MapTileBatch projectId.
                 * @member {string} projectId
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @instance
                 */
                MapTileBatch.prototype.projectId = "";

                /**
                 * MapTileBatch layoutVersion.
                 * @member {string} layoutVersion
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @instance
                 */
                MapTileBatch.prototype.layoutVersion = "";

                /**
                 * MapTileBatch tiles.
                 * @member {Array.<codescalpel.map.v1.IMapTile>} tiles
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @instance
                 */
                MapTileBatch.prototype.tiles = $util.emptyArray;

                /**
                 * Creates a new MapTileBatch instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {codescalpel.map.v1.IMapTileBatch=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.MapTileBatch} MapTileBatch instance
                 */
                MapTileBatch.create = function create(properties) {
                    return new MapTileBatch(properties);
                };

                /**
                 * Encodes the specified MapTileBatch message. Does not implicitly {@link codescalpel.map.v1.MapTileBatch.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {codescalpel.map.v1.IMapTileBatch} message MapTileBatch message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                MapTileBatch.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        writer.uint32(/* id 1, wireType 2 =*/10).string(message.projectId);
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        writer.uint32(/* id 2, wireType 2 =*/18).string(message.layoutVersion);
                    if (message.tiles != null && message.tiles.length)
                        for (let i = 0; i < message.tiles.length; ++i)
                            $root.codescalpel.map.v1.MapTile.encode(message.tiles[i], writer.uint32(/* id 3, wireType 2 =*/26).fork(), q + 1).ldelim();
                    return writer;
                };

                /**
                 * Encodes the specified MapTileBatch message, length delimited. Does not implicitly {@link codescalpel.map.v1.MapTileBatch.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {codescalpel.map.v1.IMapTileBatch} message MapTileBatch message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                MapTileBatch.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a MapTileBatch message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.MapTileBatch} MapTileBatch
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                MapTileBatch.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.MapTileBatch();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.projectId = reader.string();
                                break;
                            }
                        case 2: {
                                message.layoutVersion = reader.string();
                                break;
                            }
                        case 3: {
                                if (!(message.tiles && message.tiles.length))
                                    message.tiles = [];
                                message.tiles.push($root.codescalpel.map.v1.MapTile.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a MapTileBatch message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.MapTileBatch} MapTileBatch
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                MapTileBatch.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a MapTileBatch message.
                 * @function verify
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                MapTileBatch.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        if (!$util.isString(message.projectId))
                            return "projectId: string expected";
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        if (!$util.isString(message.layoutVersion))
                            return "layoutVersion: string expected";
                    if (message.tiles != null && Object.hasOwnProperty.call(message, "tiles")) {
                        if (!Array.isArray(message.tiles))
                            return "tiles: array expected";
                        for (let i = 0; i < message.tiles.length; ++i) {
                            let error = $root.codescalpel.map.v1.MapTile.verify(message.tiles[i], long + 1);
                            if (error)
                                return "tiles." + error;
                        }
                    }
                    return null;
                };

                /**
                 * Creates a MapTileBatch message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.MapTileBatch} MapTileBatch
                 */
                MapTileBatch.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.MapTileBatch)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.MapTileBatch: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.MapTileBatch();
                    if (object.projectId != null)
                        message.projectId = String(object.projectId);
                    if (object.layoutVersion != null)
                        message.layoutVersion = String(object.layoutVersion);
                    if (object.tiles) {
                        if (!Array.isArray(object.tiles))
                            throw TypeError(".codescalpel.map.v1.MapTileBatch.tiles: array expected");
                        message.tiles = [];
                        for (let i = 0; i < object.tiles.length; ++i) {
                            if (!$util.isObject(object.tiles[i]))
                                throw TypeError(".codescalpel.map.v1.MapTileBatch.tiles: object expected");
                            message.tiles[i] = $root.codescalpel.map.v1.MapTile.fromObject(object.tiles[i], long + 1);
                        }
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a MapTileBatch message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {codescalpel.map.v1.MapTileBatch} message MapTileBatch
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                MapTileBatch.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.tiles = [];
                    if (options.defaults) {
                        object.projectId = "";
                        object.layoutVersion = "";
                    }
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        object.projectId = message.projectId;
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        object.layoutVersion = message.layoutVersion;
                    if (message.tiles && message.tiles.length) {
                        object.tiles = [];
                        for (let j = 0; j < message.tiles.length; ++j)
                            object.tiles[j] = $root.codescalpel.map.v1.MapTile.toObject(message.tiles[j], options, q + 1);
                    }
                    return object;
                };

                /**
                 * Converts this MapTileBatch to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                MapTileBatch.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for MapTileBatch
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.MapTileBatch
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                MapTileBatch.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.MapTileBatch";
                };

                return MapTileBatch;
            })();

            v1.MapTile = (function() {

                /**
                 * Properties of a MapTile.
                 * @memberof codescalpel.map.v1
                 * @interface IMapTile
                 * @property {string|null} [projectId] MapTile projectId
                 * @property {string|null} [layoutVersion] MapTile layoutVersion
                 * @property {number|null} [lod] MapTile lod
                 * @property {number|null} [cellX] MapTile cellX
                 * @property {number|null} [cellY] MapTile cellY
                 * @property {codescalpel.map.v1.ICardColumns|null} [cards] MapTile cards
                 * @property {codescalpel.map.v1.IEdgeColumns|null} [edges] MapTile edges
                 * @property {codescalpel.map.v1.ILabelSet|null} [labels] MapTile labels
                 */

                /**
                 * Constructs a new MapTile.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a MapTile.
                 * @implements IMapTile
                 * @constructor
                 * @param {codescalpel.map.v1.IMapTile=} [properties] Properties to set
                 */
                function MapTile(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * MapTile projectId.
                 * @member {string} projectId
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.projectId = "";

                /**
                 * MapTile layoutVersion.
                 * @member {string} layoutVersion
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.layoutVersion = "";

                /**
                 * MapTile lod.
                 * @member {number} lod
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.lod = 0;

                /**
                 * MapTile cellX.
                 * @member {number} cellX
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.cellX = 0;

                /**
                 * MapTile cellY.
                 * @member {number} cellY
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.cellY = 0;

                /**
                 * MapTile cards.
                 * @member {codescalpel.map.v1.ICardColumns|null|undefined} cards
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.cards = null;

                /**
                 * MapTile edges.
                 * @member {codescalpel.map.v1.IEdgeColumns|null|undefined} edges
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.edges = null;

                /**
                 * MapTile labels.
                 * @member {codescalpel.map.v1.ILabelSet|null|undefined} labels
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.labels = null;

                /**
                 * Creates a new MapTile instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {codescalpel.map.v1.IMapTile=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.MapTile} MapTile instance
                 */
                MapTile.create = function create(properties) {
                    return new MapTile(properties);
                };

                /**
                 * Encodes the specified MapTile message. Does not implicitly {@link codescalpel.map.v1.MapTile.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {codescalpel.map.v1.IMapTile} message MapTile message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                MapTile.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        writer.uint32(/* id 1, wireType 2 =*/10).string(message.projectId);
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        writer.uint32(/* id 2, wireType 2 =*/18).string(message.layoutVersion);
                    if (message.lod != null && Object.hasOwnProperty.call(message, "lod"))
                        writer.uint32(/* id 3, wireType 0 =*/24).int32(message.lod);
                    if (message.cellX != null && Object.hasOwnProperty.call(message, "cellX"))
                        writer.uint32(/* id 4, wireType 0 =*/32).int32(message.cellX);
                    if (message.cellY != null && Object.hasOwnProperty.call(message, "cellY"))
                        writer.uint32(/* id 5, wireType 0 =*/40).int32(message.cellY);
                    if (message.cards != null && Object.hasOwnProperty.call(message, "cards"))
                        $root.codescalpel.map.v1.CardColumns.encode(message.cards, writer.uint32(/* id 6, wireType 2 =*/50).fork(), q + 1).ldelim();
                    if (message.edges != null && Object.hasOwnProperty.call(message, "edges"))
                        $root.codescalpel.map.v1.EdgeColumns.encode(message.edges, writer.uint32(/* id 7, wireType 2 =*/58).fork(), q + 1).ldelim();
                    if (message.labels != null && Object.hasOwnProperty.call(message, "labels"))
                        $root.codescalpel.map.v1.LabelSet.encode(message.labels, writer.uint32(/* id 8, wireType 2 =*/66).fork(), q + 1).ldelim();
                    return writer;
                };

                /**
                 * Encodes the specified MapTile message, length delimited. Does not implicitly {@link codescalpel.map.v1.MapTile.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {codescalpel.map.v1.IMapTile} message MapTile message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                MapTile.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a MapTile message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.MapTile} MapTile
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                MapTile.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.MapTile();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.projectId = reader.string();
                                break;
                            }
                        case 2: {
                                message.layoutVersion = reader.string();
                                break;
                            }
                        case 3: {
                                message.lod = reader.int32();
                                break;
                            }
                        case 4: {
                                message.cellX = reader.int32();
                                break;
                            }
                        case 5: {
                                message.cellY = reader.int32();
                                break;
                            }
                        case 6: {
                                message.cards = $root.codescalpel.map.v1.CardColumns.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 7: {
                                message.edges = $root.codescalpel.map.v1.EdgeColumns.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 8: {
                                message.labels = $root.codescalpel.map.v1.LabelSet.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a MapTile message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.MapTile} MapTile
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                MapTile.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a MapTile message.
                 * @function verify
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                MapTile.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        if (!$util.isString(message.projectId))
                            return "projectId: string expected";
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        if (!$util.isString(message.layoutVersion))
                            return "layoutVersion: string expected";
                    if (message.lod != null && Object.hasOwnProperty.call(message, "lod"))
                        if (!$util.isInteger(message.lod))
                            return "lod: integer expected";
                    if (message.cellX != null && Object.hasOwnProperty.call(message, "cellX"))
                        if (!$util.isInteger(message.cellX))
                            return "cellX: integer expected";
                    if (message.cellY != null && Object.hasOwnProperty.call(message, "cellY"))
                        if (!$util.isInteger(message.cellY))
                            return "cellY: integer expected";
                    if (message.cards != null && Object.hasOwnProperty.call(message, "cards")) {
                        let error = $root.codescalpel.map.v1.CardColumns.verify(message.cards, long + 1);
                        if (error)
                            return "cards." + error;
                    }
                    if (message.edges != null && Object.hasOwnProperty.call(message, "edges")) {
                        let error = $root.codescalpel.map.v1.EdgeColumns.verify(message.edges, long + 1);
                        if (error)
                            return "edges." + error;
                    }
                    if (message.labels != null && Object.hasOwnProperty.call(message, "labels")) {
                        let error = $root.codescalpel.map.v1.LabelSet.verify(message.labels, long + 1);
                        if (error)
                            return "labels." + error;
                    }
                    return null;
                };

                /**
                 * Creates a MapTile message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.MapTile} MapTile
                 */
                MapTile.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.MapTile)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.MapTile: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.MapTile();
                    if (object.projectId != null)
                        message.projectId = String(object.projectId);
                    if (object.layoutVersion != null)
                        message.layoutVersion = String(object.layoutVersion);
                    if (object.lod != null)
                        message.lod = object.lod | 0;
                    if (object.cellX != null)
                        message.cellX = object.cellX | 0;
                    if (object.cellY != null)
                        message.cellY = object.cellY | 0;
                    if (object.cards != null) {
                        if (!$util.isObject(object.cards))
                            throw TypeError(".codescalpel.map.v1.MapTile.cards: object expected");
                        message.cards = $root.codescalpel.map.v1.CardColumns.fromObject(object.cards, long + 1);
                    }
                    if (object.edges != null) {
                        if (!$util.isObject(object.edges))
                            throw TypeError(".codescalpel.map.v1.MapTile.edges: object expected");
                        message.edges = $root.codescalpel.map.v1.EdgeColumns.fromObject(object.edges, long + 1);
                    }
                    if (object.labels != null) {
                        if (!$util.isObject(object.labels))
                            throw TypeError(".codescalpel.map.v1.MapTile.labels: object expected");
                        message.labels = $root.codescalpel.map.v1.LabelSet.fromObject(object.labels, long + 1);
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a MapTile message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {codescalpel.map.v1.MapTile} message MapTile
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                MapTile.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.projectId = "";
                        object.layoutVersion = "";
                        object.lod = 0;
                        object.cellX = 0;
                        object.cellY = 0;
                        object.cards = null;
                        object.edges = null;
                        object.labels = null;
                    }
                    if (message.projectId != null && Object.hasOwnProperty.call(message, "projectId"))
                        object.projectId = message.projectId;
                    if (message.layoutVersion != null && Object.hasOwnProperty.call(message, "layoutVersion"))
                        object.layoutVersion = message.layoutVersion;
                    if (message.lod != null && Object.hasOwnProperty.call(message, "lod"))
                        object.lod = message.lod;
                    if (message.cellX != null && Object.hasOwnProperty.call(message, "cellX"))
                        object.cellX = message.cellX;
                    if (message.cellY != null && Object.hasOwnProperty.call(message, "cellY"))
                        object.cellY = message.cellY;
                    if (message.cards != null && Object.hasOwnProperty.call(message, "cards"))
                        object.cards = $root.codescalpel.map.v1.CardColumns.toObject(message.cards, options, q + 1);
                    if (message.edges != null && Object.hasOwnProperty.call(message, "edges"))
                        object.edges = $root.codescalpel.map.v1.EdgeColumns.toObject(message.edges, options, q + 1);
                    if (message.labels != null && Object.hasOwnProperty.call(message, "labels"))
                        object.labels = $root.codescalpel.map.v1.LabelSet.toObject(message.labels, options, q + 1);
                    return object;
                };

                /**
                 * Converts this MapTile to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                MapTile.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for MapTile
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.MapTile
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                MapTile.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.MapTile";
                };

                return MapTile;
            })();

            return v1;
        })();

        return map;
    })();

    return codescalpel;
})();

export { $root as default };
