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

            v1.TrunkLine = (function() {

                /**
                 * Properties of a TrunkLine.
                 * @memberof codescalpel.map.v1
                 * @interface ITrunkLine
                 * @property {string|null} [id] TrunkLine id
                 * @property {Array.<number>|null} [points] TrunkLine points
                 * @property {number|null} [width] TrunkLine width
                 * @property {string|null} [dominantClass] TrunkLine dominantClass
                 * @property {number|null} [totalFlow] TrunkLine totalFlow
                 * @property {number|null} [cornerRadius] TrunkLine cornerRadius
                 * @property {string|null} [communityA] TrunkLine communityA
                 * @property {string|null} [communityB] TrunkLine communityB
                 */

                /**
                 * Constructs a new TrunkLine.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a TrunkLine.
                 * @implements ITrunkLine
                 * @constructor
                 * @param {codescalpel.map.v1.ITrunkLine=} [properties] Properties to set
                 */
                function TrunkLine(properties) {
                    this.points = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * TrunkLine id.
                 * @member {string} id
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 */
                TrunkLine.prototype.id = "";

                /**
                 * TrunkLine points.
                 * @member {Array.<number>} points
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 */
                TrunkLine.prototype.points = $util.emptyArray;

                /**
                 * TrunkLine width.
                 * @member {number} width
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 */
                TrunkLine.prototype.width = 0;

                /**
                 * TrunkLine dominantClass.
                 * @member {string} dominantClass
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 */
                TrunkLine.prototype.dominantClass = "";

                /**
                 * TrunkLine totalFlow.
                 * @member {number} totalFlow
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 */
                TrunkLine.prototype.totalFlow = 0;

                /**
                 * TrunkLine cornerRadius.
                 * @member {number} cornerRadius
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 */
                TrunkLine.prototype.cornerRadius = 0;

                /**
                 * TrunkLine communityA.
                 * @member {string} communityA
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 */
                TrunkLine.prototype.communityA = "";

                /**
                 * TrunkLine communityB.
                 * @member {string} communityB
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 */
                TrunkLine.prototype.communityB = "";

                /**
                 * Creates a new TrunkLine instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {codescalpel.map.v1.ITrunkLine=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.TrunkLine} TrunkLine instance
                 */
                TrunkLine.create = function create(properties) {
                    return new TrunkLine(properties);
                };

                /**
                 * Encodes the specified TrunkLine message. Does not implicitly {@link codescalpel.map.v1.TrunkLine.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {codescalpel.map.v1.ITrunkLine} message TrunkLine message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                TrunkLine.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.id != null && Object.hasOwnProperty.call(message, "id"))
                        writer.uint32(/* id 1, wireType 2 =*/10).string(message.id);
                    if (message.points != null && message.points.length) {
                        writer.uint32(/* id 2, wireType 2 =*/18).fork();
                        for (let i = 0; i < message.points.length; ++i)
                            writer.double(message.points[i]);
                        writer.ldelim();
                    }
                    if (message.width != null && Object.hasOwnProperty.call(message, "width"))
                        writer.uint32(/* id 3, wireType 1 =*/25).double(message.width);
                    if (message.dominantClass != null && Object.hasOwnProperty.call(message, "dominantClass"))
                        writer.uint32(/* id 4, wireType 2 =*/34).string(message.dominantClass);
                    if (message.totalFlow != null && Object.hasOwnProperty.call(message, "totalFlow"))
                        writer.uint32(/* id 5, wireType 0 =*/40).int32(message.totalFlow);
                    if (message.cornerRadius != null && Object.hasOwnProperty.call(message, "cornerRadius"))
                        writer.uint32(/* id 6, wireType 1 =*/49).double(message.cornerRadius);
                    if (message.communityA != null && Object.hasOwnProperty.call(message, "communityA"))
                        writer.uint32(/* id 7, wireType 2 =*/58).string(message.communityA);
                    if (message.communityB != null && Object.hasOwnProperty.call(message, "communityB"))
                        writer.uint32(/* id 8, wireType 2 =*/66).string(message.communityB);
                    return writer;
                };

                /**
                 * Encodes the specified TrunkLine message, length delimited. Does not implicitly {@link codescalpel.map.v1.TrunkLine.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {codescalpel.map.v1.ITrunkLine} message TrunkLine message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                TrunkLine.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a TrunkLine message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.TrunkLine} TrunkLine
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                TrunkLine.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.TrunkLine();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.id = reader.string();
                                break;
                            }
                        case 2: {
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
                        case 3: {
                                message.width = reader.double();
                                break;
                            }
                        case 4: {
                                message.dominantClass = reader.string();
                                break;
                            }
                        case 5: {
                                message.totalFlow = reader.int32();
                                break;
                            }
                        case 6: {
                                message.cornerRadius = reader.double();
                                break;
                            }
                        case 7: {
                                message.communityA = reader.string();
                                break;
                            }
                        case 8: {
                                message.communityB = reader.string();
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
                 * Decodes a TrunkLine message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.TrunkLine} TrunkLine
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                TrunkLine.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a TrunkLine message.
                 * @function verify
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                TrunkLine.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.id != null && Object.hasOwnProperty.call(message, "id"))
                        if (!$util.isString(message.id))
                            return "id: string expected";
                    if (message.points != null && Object.hasOwnProperty.call(message, "points")) {
                        if (!Array.isArray(message.points))
                            return "points: array expected";
                        for (let i = 0; i < message.points.length; ++i)
                            if (typeof message.points[i] !== "number")
                                return "points: number[] expected";
                    }
                    if (message.width != null && Object.hasOwnProperty.call(message, "width"))
                        if (typeof message.width !== "number")
                            return "width: number expected";
                    if (message.dominantClass != null && Object.hasOwnProperty.call(message, "dominantClass"))
                        if (!$util.isString(message.dominantClass))
                            return "dominantClass: string expected";
                    if (message.totalFlow != null && Object.hasOwnProperty.call(message, "totalFlow"))
                        if (!$util.isInteger(message.totalFlow))
                            return "totalFlow: integer expected";
                    if (message.cornerRadius != null && Object.hasOwnProperty.call(message, "cornerRadius"))
                        if (typeof message.cornerRadius !== "number")
                            return "cornerRadius: number expected";
                    if (message.communityA != null && Object.hasOwnProperty.call(message, "communityA"))
                        if (!$util.isString(message.communityA))
                            return "communityA: string expected";
                    if (message.communityB != null && Object.hasOwnProperty.call(message, "communityB"))
                        if (!$util.isString(message.communityB))
                            return "communityB: string expected";
                    return null;
                };

                /**
                 * Creates a TrunkLine message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.TrunkLine} TrunkLine
                 */
                TrunkLine.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.TrunkLine)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.TrunkLine: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.TrunkLine();
                    if (object.id != null)
                        message.id = String(object.id);
                    if (object.points) {
                        if (!Array.isArray(object.points))
                            throw TypeError(".codescalpel.map.v1.TrunkLine.points: array expected");
                        message.points = [];
                        for (let i = 0; i < object.points.length; ++i)
                            message.points[i] = Number(object.points[i]);
                    }
                    if (object.width != null)
                        message.width = Number(object.width);
                    if (object.dominantClass != null)
                        message.dominantClass = String(object.dominantClass);
                    if (object.totalFlow != null)
                        message.totalFlow = object.totalFlow | 0;
                    if (object.cornerRadius != null)
                        message.cornerRadius = Number(object.cornerRadius);
                    if (object.communityA != null)
                        message.communityA = String(object.communityA);
                    if (object.communityB != null)
                        message.communityB = String(object.communityB);
                    return message;
                };

                /**
                 * Creates a plain object from a TrunkLine message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {codescalpel.map.v1.TrunkLine} message TrunkLine
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                TrunkLine.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.points = [];
                    if (options.defaults) {
                        object.id = "";
                        object.width = 0;
                        object.dominantClass = "";
                        object.totalFlow = 0;
                        object.cornerRadius = 0;
                        object.communityA = "";
                        object.communityB = "";
                    }
                    if (message.id != null && Object.hasOwnProperty.call(message, "id"))
                        object.id = message.id;
                    if (message.points && message.points.length) {
                        object.points = [];
                        for (let j = 0; j < message.points.length; ++j)
                            object.points[j] = options.json && !isFinite(message.points[j]) ? String(message.points[j]) : message.points[j];
                    }
                    if (message.width != null && Object.hasOwnProperty.call(message, "width"))
                        object.width = options.json && !isFinite(message.width) ? String(message.width) : message.width;
                    if (message.dominantClass != null && Object.hasOwnProperty.call(message, "dominantClass"))
                        object.dominantClass = message.dominantClass;
                    if (message.totalFlow != null && Object.hasOwnProperty.call(message, "totalFlow"))
                        object.totalFlow = message.totalFlow;
                    if (message.cornerRadius != null && Object.hasOwnProperty.call(message, "cornerRadius"))
                        object.cornerRadius = options.json && !isFinite(message.cornerRadius) ? String(message.cornerRadius) : message.cornerRadius;
                    if (message.communityA != null && Object.hasOwnProperty.call(message, "communityA"))
                        object.communityA = message.communityA;
                    if (message.communityB != null && Object.hasOwnProperty.call(message, "communityB"))
                        object.communityB = message.communityB;
                    return object;
                };

                /**
                 * Converts this TrunkLine to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                TrunkLine.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for TrunkLine
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.TrunkLine
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                TrunkLine.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.TrunkLine";
                };

                return TrunkLine;
            })();

            v1.LowClarityLayer = (function() {

                /**
                 * Properties of a LowClarityLayer.
                 * @memberof codescalpel.map.v1
                 * @interface ILowClarityLayer
                 * @property {Array.<string>|null} [communityId] LowClarityLayer communityId
                 * @property {Array.<number>|null} [communityX] LowClarityLayer communityX
                 * @property {Array.<number>|null} [communityY] LowClarityLayer communityY
                 * @property {Array.<number>|null} [communityW] LowClarityLayer communityW
                 * @property {Array.<number>|null} [communityH] LowClarityLayer communityH
                 * @property {Array.<number>|null} [communityNodeCount] LowClarityLayer communityNodeCount
                 * @property {Array.<codescalpel.map.v1.ITrunkLine>|null} [trunks] LowClarityLayer trunks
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
                    this.communityId = [];
                    this.communityX = [];
                    this.communityY = [];
                    this.communityW = [];
                    this.communityH = [];
                    this.communityNodeCount = [];
                    this.trunks = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * LowClarityLayer communityId.
                 * @member {Array.<string>} communityId
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.communityId = $util.emptyArray;

                /**
                 * LowClarityLayer communityX.
                 * @member {Array.<number>} communityX
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.communityX = $util.emptyArray;

                /**
                 * LowClarityLayer communityY.
                 * @member {Array.<number>} communityY
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.communityY = $util.emptyArray;

                /**
                 * LowClarityLayer communityW.
                 * @member {Array.<number>} communityW
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.communityW = $util.emptyArray;

                /**
                 * LowClarityLayer communityH.
                 * @member {Array.<number>} communityH
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.communityH = $util.emptyArray;

                /**
                 * LowClarityLayer communityNodeCount.
                 * @member {Array.<number>} communityNodeCount
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.communityNodeCount = $util.emptyArray;

                /**
                 * LowClarityLayer trunks.
                 * @member {Array.<codescalpel.map.v1.ITrunkLine>} trunks
                 * @memberof codescalpel.map.v1.LowClarityLayer
                 * @instance
                 */
                LowClarityLayer.prototype.trunks = $util.emptyArray;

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
                    if (message.communityId != null && message.communityId.length)
                        for (let i = 0; i < message.communityId.length; ++i)
                            writer.uint32(/* id 1, wireType 2 =*/10).string(message.communityId[i]);
                    if (message.communityX != null && message.communityX.length) {
                        writer.uint32(/* id 2, wireType 2 =*/18).fork();
                        for (let i = 0; i < message.communityX.length; ++i)
                            writer.double(message.communityX[i]);
                        writer.ldelim();
                    }
                    if (message.communityY != null && message.communityY.length) {
                        writer.uint32(/* id 3, wireType 2 =*/26).fork();
                        for (let i = 0; i < message.communityY.length; ++i)
                            writer.double(message.communityY[i]);
                        writer.ldelim();
                    }
                    if (message.communityW != null && message.communityW.length) {
                        writer.uint32(/* id 4, wireType 2 =*/34).fork();
                        for (let i = 0; i < message.communityW.length; ++i)
                            writer.double(message.communityW[i]);
                        writer.ldelim();
                    }
                    if (message.communityH != null && message.communityH.length) {
                        writer.uint32(/* id 5, wireType 2 =*/42).fork();
                        for (let i = 0; i < message.communityH.length; ++i)
                            writer.double(message.communityH[i]);
                        writer.ldelim();
                    }
                    if (message.communityNodeCount != null && message.communityNodeCount.length) {
                        writer.uint32(/* id 6, wireType 2 =*/50).fork();
                        for (let i = 0; i < message.communityNodeCount.length; ++i)
                            writer.int32(message.communityNodeCount[i]);
                        writer.ldelim();
                    }
                    if (message.trunks != null && message.trunks.length)
                        for (let i = 0; i < message.trunks.length; ++i)
                            $root.codescalpel.map.v1.TrunkLine.encode(message.trunks[i], writer.uint32(/* id 10, wireType 2 =*/82).fork(), q + 1).ldelim();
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
                                if (!(message.communityId && message.communityId.length))
                                    message.communityId = [];
                                message.communityId.push(reader.string());
                                break;
                            }
                        case 2: {
                                if (!(message.communityX && message.communityX.length))
                                    message.communityX = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.communityX.push(reader.double());
                                } else
                                    message.communityX.push(reader.double());
                                break;
                            }
                        case 3: {
                                if (!(message.communityY && message.communityY.length))
                                    message.communityY = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.communityY.push(reader.double());
                                } else
                                    message.communityY.push(reader.double());
                                break;
                            }
                        case 4: {
                                if (!(message.communityW && message.communityW.length))
                                    message.communityW = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.communityW.push(reader.double());
                                } else
                                    message.communityW.push(reader.double());
                                break;
                            }
                        case 5: {
                                if (!(message.communityH && message.communityH.length))
                                    message.communityH = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.communityH.push(reader.double());
                                } else
                                    message.communityH.push(reader.double());
                                break;
                            }
                        case 6: {
                                if (!(message.communityNodeCount && message.communityNodeCount.length))
                                    message.communityNodeCount = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.communityNodeCount.push(reader.int32());
                                } else
                                    message.communityNodeCount.push(reader.int32());
                                break;
                            }
                        case 10: {
                                if (!(message.trunks && message.trunks.length))
                                    message.trunks = [];
                                message.trunks.push($root.codescalpel.map.v1.TrunkLine.decode(reader, reader.uint32(), undefined, long + 1));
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
                    if (message.communityId != null && Object.hasOwnProperty.call(message, "communityId")) {
                        if (!Array.isArray(message.communityId))
                            return "communityId: array expected";
                        for (let i = 0; i < message.communityId.length; ++i)
                            if (!$util.isString(message.communityId[i]))
                                return "communityId: string[] expected";
                    }
                    if (message.communityX != null && Object.hasOwnProperty.call(message, "communityX")) {
                        if (!Array.isArray(message.communityX))
                            return "communityX: array expected";
                        for (let i = 0; i < message.communityX.length; ++i)
                            if (typeof message.communityX[i] !== "number")
                                return "communityX: number[] expected";
                    }
                    if (message.communityY != null && Object.hasOwnProperty.call(message, "communityY")) {
                        if (!Array.isArray(message.communityY))
                            return "communityY: array expected";
                        for (let i = 0; i < message.communityY.length; ++i)
                            if (typeof message.communityY[i] !== "number")
                                return "communityY: number[] expected";
                    }
                    if (message.communityW != null && Object.hasOwnProperty.call(message, "communityW")) {
                        if (!Array.isArray(message.communityW))
                            return "communityW: array expected";
                        for (let i = 0; i < message.communityW.length; ++i)
                            if (typeof message.communityW[i] !== "number")
                                return "communityW: number[] expected";
                    }
                    if (message.communityH != null && Object.hasOwnProperty.call(message, "communityH")) {
                        if (!Array.isArray(message.communityH))
                            return "communityH: array expected";
                        for (let i = 0; i < message.communityH.length; ++i)
                            if (typeof message.communityH[i] !== "number")
                                return "communityH: number[] expected";
                    }
                    if (message.communityNodeCount != null && Object.hasOwnProperty.call(message, "communityNodeCount")) {
                        if (!Array.isArray(message.communityNodeCount))
                            return "communityNodeCount: array expected";
                        for (let i = 0; i < message.communityNodeCount.length; ++i)
                            if (!$util.isInteger(message.communityNodeCount[i]))
                                return "communityNodeCount: integer[] expected";
                    }
                    if (message.trunks != null && Object.hasOwnProperty.call(message, "trunks")) {
                        if (!Array.isArray(message.trunks))
                            return "trunks: array expected";
                        for (let i = 0; i < message.trunks.length; ++i) {
                            let error = $root.codescalpel.map.v1.TrunkLine.verify(message.trunks[i], long + 1);
                            if (error)
                                return "trunks." + error;
                        }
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
                    if (object.communityId) {
                        if (!Array.isArray(object.communityId))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.communityId: array expected");
                        message.communityId = [];
                        for (let i = 0; i < object.communityId.length; ++i)
                            message.communityId[i] = String(object.communityId[i]);
                    }
                    if (object.communityX) {
                        if (!Array.isArray(object.communityX))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.communityX: array expected");
                        message.communityX = [];
                        for (let i = 0; i < object.communityX.length; ++i)
                            message.communityX[i] = Number(object.communityX[i]);
                    }
                    if (object.communityY) {
                        if (!Array.isArray(object.communityY))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.communityY: array expected");
                        message.communityY = [];
                        for (let i = 0; i < object.communityY.length; ++i)
                            message.communityY[i] = Number(object.communityY[i]);
                    }
                    if (object.communityW) {
                        if (!Array.isArray(object.communityW))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.communityW: array expected");
                        message.communityW = [];
                        for (let i = 0; i < object.communityW.length; ++i)
                            message.communityW[i] = Number(object.communityW[i]);
                    }
                    if (object.communityH) {
                        if (!Array.isArray(object.communityH))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.communityH: array expected");
                        message.communityH = [];
                        for (let i = 0; i < object.communityH.length; ++i)
                            message.communityH[i] = Number(object.communityH[i]);
                    }
                    if (object.communityNodeCount) {
                        if (!Array.isArray(object.communityNodeCount))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.communityNodeCount: array expected");
                        message.communityNodeCount = [];
                        for (let i = 0; i < object.communityNodeCount.length; ++i)
                            message.communityNodeCount[i] = object.communityNodeCount[i] | 0;
                    }
                    if (object.trunks) {
                        if (!Array.isArray(object.trunks))
                            throw TypeError(".codescalpel.map.v1.LowClarityLayer.trunks: array expected");
                        message.trunks = [];
                        for (let i = 0; i < object.trunks.length; ++i) {
                            if (!$util.isObject(object.trunks[i]))
                                throw TypeError(".codescalpel.map.v1.LowClarityLayer.trunks: object expected");
                            message.trunks[i] = $root.codescalpel.map.v1.TrunkLine.fromObject(object.trunks[i], long + 1);
                        }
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
                    if (options.arrays || options.defaults) {
                        object.communityId = [];
                        object.communityX = [];
                        object.communityY = [];
                        object.communityW = [];
                        object.communityH = [];
                        object.communityNodeCount = [];
                        object.trunks = [];
                    }
                    if (message.communityId && message.communityId.length) {
                        object.communityId = [];
                        for (let j = 0; j < message.communityId.length; ++j)
                            object.communityId[j] = message.communityId[j];
                    }
                    if (message.communityX && message.communityX.length) {
                        object.communityX = [];
                        for (let j = 0; j < message.communityX.length; ++j)
                            object.communityX[j] = options.json && !isFinite(message.communityX[j]) ? String(message.communityX[j]) : message.communityX[j];
                    }
                    if (message.communityY && message.communityY.length) {
                        object.communityY = [];
                        for (let j = 0; j < message.communityY.length; ++j)
                            object.communityY[j] = options.json && !isFinite(message.communityY[j]) ? String(message.communityY[j]) : message.communityY[j];
                    }
                    if (message.communityW && message.communityW.length) {
                        object.communityW = [];
                        for (let j = 0; j < message.communityW.length; ++j)
                            object.communityW[j] = options.json && !isFinite(message.communityW[j]) ? String(message.communityW[j]) : message.communityW[j];
                    }
                    if (message.communityH && message.communityH.length) {
                        object.communityH = [];
                        for (let j = 0; j < message.communityH.length; ++j)
                            object.communityH[j] = options.json && !isFinite(message.communityH[j]) ? String(message.communityH[j]) : message.communityH[j];
                    }
                    if (message.communityNodeCount && message.communityNodeCount.length) {
                        object.communityNodeCount = [];
                        for (let j = 0; j < message.communityNodeCount.length; ++j)
                            object.communityNodeCount[j] = message.communityNodeCount[j];
                    }
                    if (message.trunks && message.trunks.length) {
                        object.trunks = [];
                        for (let j = 0; j < message.trunks.length; ++j)
                            object.trunks[j] = $root.codescalpel.map.v1.TrunkLine.toObject(message.trunks[j], options, q + 1);
                    }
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

            v1.NodeColumns = (function() {

                /**
                 * Properties of a NodeColumns.
                 * @memberof codescalpel.map.v1
                 * @interface INodeColumns
                 * @property {Array.<string>|null} [id] NodeColumns id
                 * @property {Array.<number>|null} [x] NodeColumns x
                 * @property {Array.<number>|null} [y] NodeColumns y
                 * @property {Array.<number>|null} [w] NodeColumns w
                 * @property {Array.<number>|null} [h] NodeColumns h
                 * @property {Array.<number>|null} [areaTier] NodeColumns areaTier
                 * @property {Array.<string>|null} [communityId] NodeColumns communityId
                 * @property {Array.<number>|null} [level] NodeColumns level
                 * @property {Array.<number>|null} [symbolCount] NodeColumns symbolCount
                 */

                /**
                 * Constructs a new NodeColumns.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a NodeColumns.
                 * @implements INodeColumns
                 * @constructor
                 * @param {codescalpel.map.v1.INodeColumns=} [properties] Properties to set
                 */
                function NodeColumns(properties) {
                    this.id = [];
                    this.x = [];
                    this.y = [];
                    this.w = [];
                    this.h = [];
                    this.areaTier = [];
                    this.communityId = [];
                    this.level = [];
                    this.symbolCount = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * NodeColumns id.
                 * @member {Array.<string>} id
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.id = $util.emptyArray;

                /**
                 * NodeColumns x.
                 * @member {Array.<number>} x
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.x = $util.emptyArray;

                /**
                 * NodeColumns y.
                 * @member {Array.<number>} y
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.y = $util.emptyArray;

                /**
                 * NodeColumns w.
                 * @member {Array.<number>} w
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.w = $util.emptyArray;

                /**
                 * NodeColumns h.
                 * @member {Array.<number>} h
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.h = $util.emptyArray;

                /**
                 * NodeColumns areaTier.
                 * @member {Array.<number>} areaTier
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.areaTier = $util.emptyArray;

                /**
                 * NodeColumns communityId.
                 * @member {Array.<string>} communityId
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.communityId = $util.emptyArray;

                /**
                 * NodeColumns level.
                 * @member {Array.<number>} level
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.level = $util.emptyArray;

                /**
                 * NodeColumns symbolCount.
                 * @member {Array.<number>} symbolCount
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 */
                NodeColumns.prototype.symbolCount = $util.emptyArray;

                /**
                 * Creates a new NodeColumns instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {codescalpel.map.v1.INodeColumns=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.NodeColumns} NodeColumns instance
                 */
                NodeColumns.create = function create(properties) {
                    return new NodeColumns(properties);
                };

                /**
                 * Encodes the specified NodeColumns message. Does not implicitly {@link codescalpel.map.v1.NodeColumns.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {codescalpel.map.v1.INodeColumns} message NodeColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                NodeColumns.encode = function encode(message, writer, q) {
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
                    if (message.areaTier != null && message.areaTier.length) {
                        writer.uint32(/* id 6, wireType 2 =*/50).fork();
                        for (let i = 0; i < message.areaTier.length; ++i)
                            writer.int32(message.areaTier[i]);
                        writer.ldelim();
                    }
                    if (message.communityId != null && message.communityId.length)
                        for (let i = 0; i < message.communityId.length; ++i)
                            writer.uint32(/* id 7, wireType 2 =*/58).string(message.communityId[i]);
                    if (message.level != null && message.level.length) {
                        writer.uint32(/* id 8, wireType 2 =*/66).fork();
                        for (let i = 0; i < message.level.length; ++i)
                            writer.int32(message.level[i]);
                        writer.ldelim();
                    }
                    if (message.symbolCount != null && message.symbolCount.length) {
                        writer.uint32(/* id 9, wireType 2 =*/74).fork();
                        for (let i = 0; i < message.symbolCount.length; ++i)
                            writer.int32(message.symbolCount[i]);
                        writer.ldelim();
                    }
                    return writer;
                };

                /**
                 * Encodes the specified NodeColumns message, length delimited. Does not implicitly {@link codescalpel.map.v1.NodeColumns.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {codescalpel.map.v1.INodeColumns} message NodeColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                NodeColumns.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a NodeColumns message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.NodeColumns} NodeColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                NodeColumns.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.NodeColumns();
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
                        case 7: {
                                if (!(message.communityId && message.communityId.length))
                                    message.communityId = [];
                                message.communityId.push(reader.string());
                                break;
                            }
                        case 8: {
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
                        case 9: {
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
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    return message;
                };

                /**
                 * Decodes a NodeColumns message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.NodeColumns} NodeColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                NodeColumns.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a NodeColumns message.
                 * @function verify
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                NodeColumns.verify = function verify(message, long) {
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
                    if (message.areaTier != null && Object.hasOwnProperty.call(message, "areaTier")) {
                        if (!Array.isArray(message.areaTier))
                            return "areaTier: array expected";
                        for (let i = 0; i < message.areaTier.length; ++i)
                            if (!$util.isInteger(message.areaTier[i]))
                                return "areaTier: integer[] expected";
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
                    return null;
                };

                /**
                 * Creates a NodeColumns message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.NodeColumns} NodeColumns
                 */
                NodeColumns.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.NodeColumns)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.NodeColumns: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.NodeColumns();
                    if (object.id) {
                        if (!Array.isArray(object.id))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.id: array expected");
                        message.id = [];
                        for (let i = 0; i < object.id.length; ++i)
                            message.id[i] = String(object.id[i]);
                    }
                    if (object.x) {
                        if (!Array.isArray(object.x))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.x: array expected");
                        message.x = [];
                        for (let i = 0; i < object.x.length; ++i)
                            message.x[i] = Number(object.x[i]);
                    }
                    if (object.y) {
                        if (!Array.isArray(object.y))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.y: array expected");
                        message.y = [];
                        for (let i = 0; i < object.y.length; ++i)
                            message.y[i] = Number(object.y[i]);
                    }
                    if (object.w) {
                        if (!Array.isArray(object.w))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.w: array expected");
                        message.w = [];
                        for (let i = 0; i < object.w.length; ++i)
                            message.w[i] = Number(object.w[i]);
                    }
                    if (object.h) {
                        if (!Array.isArray(object.h))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.h: array expected");
                        message.h = [];
                        for (let i = 0; i < object.h.length; ++i)
                            message.h[i] = Number(object.h[i]);
                    }
                    if (object.areaTier) {
                        if (!Array.isArray(object.areaTier))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.areaTier: array expected");
                        message.areaTier = [];
                        for (let i = 0; i < object.areaTier.length; ++i)
                            message.areaTier[i] = object.areaTier[i] | 0;
                    }
                    if (object.communityId) {
                        if (!Array.isArray(object.communityId))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.communityId: array expected");
                        message.communityId = [];
                        for (let i = 0; i < object.communityId.length; ++i)
                            message.communityId[i] = String(object.communityId[i]);
                    }
                    if (object.level) {
                        if (!Array.isArray(object.level))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.level: array expected");
                        message.level = [];
                        for (let i = 0; i < object.level.length; ++i)
                            message.level[i] = object.level[i] | 0;
                    }
                    if (object.symbolCount) {
                        if (!Array.isArray(object.symbolCount))
                            throw TypeError(".codescalpel.map.v1.NodeColumns.symbolCount: array expected");
                        message.symbolCount = [];
                        for (let i = 0; i < object.symbolCount.length; ++i)
                            message.symbolCount[i] = object.symbolCount[i] | 0;
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a NodeColumns message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {codescalpel.map.v1.NodeColumns} message NodeColumns
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                NodeColumns.toObject = function toObject(message, options, q) {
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
                        object.areaTier = [];
                        object.communityId = [];
                        object.level = [];
                        object.symbolCount = [];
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
                    if (message.areaTier && message.areaTier.length) {
                        object.areaTier = [];
                        for (let j = 0; j < message.areaTier.length; ++j)
                            object.areaTier[j] = message.areaTier[j];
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
                    return object;
                };

                /**
                 * Converts this NodeColumns to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                NodeColumns.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for NodeColumns
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.NodeColumns
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                NodeColumns.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.NodeColumns";
                };

                return NodeColumns;
            })();

            v1.RoadColumns = (function() {

                /**
                 * Properties of a RoadColumns.
                 * @memberof codescalpel.map.v1
                 * @interface IRoadColumns
                 * @property {Array.<number>|null} [points] RoadColumns points
                 * @property {Array.<number>|null} [offset] RoadColumns offset
                 * @property {Array.<number>|null} [width] RoadColumns width
                 * @property {Array.<number>|null} [roadType] RoadColumns roadType
                 * @property {Array.<number>|null} [cornerTier] RoadColumns cornerTier
                 * @property {Array.<string>|null} [semanticClass] RoadColumns semanticClass
                 */

                /**
                 * Constructs a new RoadColumns.
                 * @memberof codescalpel.map.v1
                 * @classdesc Represents a RoadColumns.
                 * @implements IRoadColumns
                 * @constructor
                 * @param {codescalpel.map.v1.IRoadColumns=} [properties] Properties to set
                 */
                function RoadColumns(properties) {
                    this.points = [];
                    this.offset = [];
                    this.width = [];
                    this.roadType = [];
                    this.cornerTier = [];
                    this.semanticClass = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                /**
                 * RoadColumns points.
                 * @member {Array.<number>} points
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @instance
                 */
                RoadColumns.prototype.points = $util.emptyArray;

                /**
                 * RoadColumns offset.
                 * @member {Array.<number>} offset
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @instance
                 */
                RoadColumns.prototype.offset = $util.emptyArray;

                /**
                 * RoadColumns width.
                 * @member {Array.<number>} width
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @instance
                 */
                RoadColumns.prototype.width = $util.emptyArray;

                /**
                 * RoadColumns roadType.
                 * @member {Array.<number>} roadType
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @instance
                 */
                RoadColumns.prototype.roadType = $util.emptyArray;

                /**
                 * RoadColumns cornerTier.
                 * @member {Array.<number>} cornerTier
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @instance
                 */
                RoadColumns.prototype.cornerTier = $util.emptyArray;

                /**
                 * RoadColumns semanticClass.
                 * @member {Array.<string>} semanticClass
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @instance
                 */
                RoadColumns.prototype.semanticClass = $util.emptyArray;

                /**
                 * Creates a new RoadColumns instance using the specified properties.
                 * @function create
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {codescalpel.map.v1.IRoadColumns=} [properties] Properties to set
                 * @returns {codescalpel.map.v1.RoadColumns} RoadColumns instance
                 */
                RoadColumns.create = function create(properties) {
                    return new RoadColumns(properties);
                };

                /**
                 * Encodes the specified RoadColumns message. Does not implicitly {@link codescalpel.map.v1.RoadColumns.verify|verify} messages.
                 * @function encode
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {codescalpel.map.v1.IRoadColumns} message RoadColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                RoadColumns.encode = function encode(message, writer, q) {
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
                    if (message.width != null && message.width.length) {
                        writer.uint32(/* id 3, wireType 2 =*/26).fork();
                        for (let i = 0; i < message.width.length; ++i)
                            writer.double(message.width[i]);
                        writer.ldelim();
                    }
                    if (message.roadType != null && message.roadType.length) {
                        writer.uint32(/* id 4, wireType 2 =*/34).fork();
                        for (let i = 0; i < message.roadType.length; ++i)
                            writer.int32(message.roadType[i]);
                        writer.ldelim();
                    }
                    if (message.cornerTier != null && message.cornerTier.length) {
                        writer.uint32(/* id 5, wireType 2 =*/42).fork();
                        for (let i = 0; i < message.cornerTier.length; ++i)
                            writer.int32(message.cornerTier[i]);
                        writer.ldelim();
                    }
                    if (message.semanticClass != null && message.semanticClass.length)
                        for (let i = 0; i < message.semanticClass.length; ++i)
                            writer.uint32(/* id 6, wireType 2 =*/50).string(message.semanticClass[i]);
                    return writer;
                };

                /**
                 * Encodes the specified RoadColumns message, length delimited. Does not implicitly {@link codescalpel.map.v1.RoadColumns.verify|verify} messages.
                 * @function encodeDelimited
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {codescalpel.map.v1.IRoadColumns} message RoadColumns message or plain object to encode
                 * @param {$protobuf.Writer} [writer] Writer to encode to
                 * @returns {$protobuf.Writer} Writer
                 */
                RoadColumns.encodeDelimited = function encodeDelimited(message, writer) {
                    return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
                };

                /**
                 * Decodes a RoadColumns message from the specified reader or buffer.
                 * @function decode
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @param {number} [length] Message length if known beforehand
                 * @returns {codescalpel.map.v1.RoadColumns} RoadColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                RoadColumns.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end = length === undefined ? reader.len : reader.pos + length, message = new $root.codescalpel.map.v1.RoadColumns();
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
                                if (!(message.width && message.width.length))
                                    message.width = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.width.push(reader.double());
                                } else
                                    message.width.push(reader.double());
                                break;
                            }
                        case 4: {
                                if (!(message.roadType && message.roadType.length))
                                    message.roadType = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.roadType.push(reader.int32());
                                } else
                                    message.roadType.push(reader.int32());
                                break;
                            }
                        case 5: {
                                if (!(message.cornerTier && message.cornerTier.length))
                                    message.cornerTier = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    while (reader.pos < end2)
                                        message.cornerTier.push(reader.int32());
                                } else
                                    message.cornerTier.push(reader.int32());
                                break;
                            }
                        case 6: {
                                if (!(message.semanticClass && message.semanticClass.length))
                                    message.semanticClass = [];
                                message.semanticClass.push(reader.string());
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
                 * Decodes a RoadColumns message from the specified reader or buffer, length delimited.
                 * @function decodeDelimited
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
                 * @returns {codescalpel.map.v1.RoadColumns} RoadColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                RoadColumns.decodeDelimited = function decodeDelimited(reader) {
                    if (!(reader instanceof $Reader))
                        reader = new $Reader(reader);
                    return this.decode(reader, reader.uint32());
                };

                /**
                 * Verifies a RoadColumns message.
                 * @function verify
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {Object.<string,*>} message Plain object to verify
                 * @returns {string|null} `null` if valid, otherwise the reason why it is not
                 */
                RoadColumns.verify = function verify(message, long) {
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
                    if (message.width != null && Object.hasOwnProperty.call(message, "width")) {
                        if (!Array.isArray(message.width))
                            return "width: array expected";
                        for (let i = 0; i < message.width.length; ++i)
                            if (typeof message.width[i] !== "number")
                                return "width: number[] expected";
                    }
                    if (message.roadType != null && Object.hasOwnProperty.call(message, "roadType")) {
                        if (!Array.isArray(message.roadType))
                            return "roadType: array expected";
                        for (let i = 0; i < message.roadType.length; ++i)
                            if (!$util.isInteger(message.roadType[i]))
                                return "roadType: integer[] expected";
                    }
                    if (message.cornerTier != null && Object.hasOwnProperty.call(message, "cornerTier")) {
                        if (!Array.isArray(message.cornerTier))
                            return "cornerTier: array expected";
                        for (let i = 0; i < message.cornerTier.length; ++i)
                            if (!$util.isInteger(message.cornerTier[i]))
                                return "cornerTier: integer[] expected";
                    }
                    if (message.semanticClass != null && Object.hasOwnProperty.call(message, "semanticClass")) {
                        if (!Array.isArray(message.semanticClass))
                            return "semanticClass: array expected";
                        for (let i = 0; i < message.semanticClass.length; ++i)
                            if (!$util.isString(message.semanticClass[i]))
                                return "semanticClass: string[] expected";
                    }
                    return null;
                };

                /**
                 * Creates a RoadColumns message from a plain object. Also converts values to their respective internal types.
                 * @function fromObject
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {Object.<string,*>} object Plain object
                 * @returns {codescalpel.map.v1.RoadColumns} RoadColumns
                 */
                RoadColumns.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.codescalpel.map.v1.RoadColumns)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".codescalpel.map.v1.RoadColumns: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.codescalpel.map.v1.RoadColumns();
                    if (object.points) {
                        if (!Array.isArray(object.points))
                            throw TypeError(".codescalpel.map.v1.RoadColumns.points: array expected");
                        message.points = [];
                        for (let i = 0; i < object.points.length; ++i)
                            message.points[i] = Number(object.points[i]);
                    }
                    if (object.offset) {
                        if (!Array.isArray(object.offset))
                            throw TypeError(".codescalpel.map.v1.RoadColumns.offset: array expected");
                        message.offset = [];
                        for (let i = 0; i < object.offset.length; ++i)
                            message.offset[i] = object.offset[i] | 0;
                    }
                    if (object.width) {
                        if (!Array.isArray(object.width))
                            throw TypeError(".codescalpel.map.v1.RoadColumns.width: array expected");
                        message.width = [];
                        for (let i = 0; i < object.width.length; ++i)
                            message.width[i] = Number(object.width[i]);
                    }
                    if (object.roadType) {
                        if (!Array.isArray(object.roadType))
                            throw TypeError(".codescalpel.map.v1.RoadColumns.roadType: array expected");
                        message.roadType = [];
                        for (let i = 0; i < object.roadType.length; ++i)
                            message.roadType[i] = object.roadType[i] | 0;
                    }
                    if (object.cornerTier) {
                        if (!Array.isArray(object.cornerTier))
                            throw TypeError(".codescalpel.map.v1.RoadColumns.cornerTier: array expected");
                        message.cornerTier = [];
                        for (let i = 0; i < object.cornerTier.length; ++i)
                            message.cornerTier[i] = object.cornerTier[i] | 0;
                    }
                    if (object.semanticClass) {
                        if (!Array.isArray(object.semanticClass))
                            throw TypeError(".codescalpel.map.v1.RoadColumns.semanticClass: array expected");
                        message.semanticClass = [];
                        for (let i = 0; i < object.semanticClass.length; ++i)
                            message.semanticClass[i] = String(object.semanticClass[i]);
                    }
                    return message;
                };

                /**
                 * Creates a plain object from a RoadColumns message. Also converts values to other types if specified.
                 * @function toObject
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {codescalpel.map.v1.RoadColumns} message RoadColumns
                 * @param {$protobuf.IConversionOptions} [options] Conversion options
                 * @returns {Object.<string,*>} Plain object
                 */
                RoadColumns.toObject = function toObject(message, options, q) {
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
                        object.width = [];
                        object.roadType = [];
                        object.cornerTier = [];
                        object.semanticClass = [];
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
                    if (message.width && message.width.length) {
                        object.width = [];
                        for (let j = 0; j < message.width.length; ++j)
                            object.width[j] = options.json && !isFinite(message.width[j]) ? String(message.width[j]) : message.width[j];
                    }
                    if (message.roadType && message.roadType.length) {
                        object.roadType = [];
                        for (let j = 0; j < message.roadType.length; ++j)
                            object.roadType[j] = message.roadType[j];
                    }
                    if (message.cornerTier && message.cornerTier.length) {
                        object.cornerTier = [];
                        for (let j = 0; j < message.cornerTier.length; ++j)
                            object.cornerTier[j] = message.cornerTier[j];
                    }
                    if (message.semanticClass && message.semanticClass.length) {
                        object.semanticClass = [];
                        for (let j = 0; j < message.semanticClass.length; ++j)
                            object.semanticClass[j] = message.semanticClass[j];
                    }
                    return object;
                };

                /**
                 * Converts this RoadColumns to JSON.
                 * @function toJSON
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @instance
                 * @returns {Object.<string,*>} JSON object
                 */
                RoadColumns.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                /**
                 * Gets the default type url for RoadColumns
                 * @function getTypeUrl
                 * @memberof codescalpel.map.v1.RoadColumns
                 * @static
                 * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns {string} The default type url
                 */
                RoadColumns.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/codescalpel.map.v1.RoadColumns";
                };

                return RoadColumns;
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
                 * @property {codescalpel.map.v1.INodeColumns|null} [nodes] MapTile nodes
                 * @property {codescalpel.map.v1.IRoadColumns|null} [roads] MapTile roads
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
                 * MapTile nodes.
                 * @member {codescalpel.map.v1.INodeColumns|null|undefined} nodes
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.nodes = null;

                /**
                 * MapTile roads.
                 * @member {codescalpel.map.v1.IRoadColumns|null|undefined} roads
                 * @memberof codescalpel.map.v1.MapTile
                 * @instance
                 */
                MapTile.prototype.roads = null;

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
                    if (message.nodes != null && Object.hasOwnProperty.call(message, "nodes"))
                        $root.codescalpel.map.v1.NodeColumns.encode(message.nodes, writer.uint32(/* id 6, wireType 2 =*/50).fork(), q + 1).ldelim();
                    if (message.roads != null && Object.hasOwnProperty.call(message, "roads"))
                        $root.codescalpel.map.v1.RoadColumns.encode(message.roads, writer.uint32(/* id 7, wireType 2 =*/58).fork(), q + 1).ldelim();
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
                                message.nodes = $root.codescalpel.map.v1.NodeColumns.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 7: {
                                message.roads = $root.codescalpel.map.v1.RoadColumns.decode(reader, reader.uint32(), undefined, long + 1);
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
                    if (message.nodes != null && Object.hasOwnProperty.call(message, "nodes")) {
                        let error = $root.codescalpel.map.v1.NodeColumns.verify(message.nodes, long + 1);
                        if (error)
                            return "nodes." + error;
                    }
                    if (message.roads != null && Object.hasOwnProperty.call(message, "roads")) {
                        let error = $root.codescalpel.map.v1.RoadColumns.verify(message.roads, long + 1);
                        if (error)
                            return "roads." + error;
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
                    if (object.nodes != null) {
                        if (!$util.isObject(object.nodes))
                            throw TypeError(".codescalpel.map.v1.MapTile.nodes: object expected");
                        message.nodes = $root.codescalpel.map.v1.NodeColumns.fromObject(object.nodes, long + 1);
                    }
                    if (object.roads != null) {
                        if (!$util.isObject(object.roads))
                            throw TypeError(".codescalpel.map.v1.MapTile.roads: object expected");
                        message.roads = $root.codescalpel.map.v1.RoadColumns.fromObject(object.roads, long + 1);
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
                        object.nodes = null;
                        object.roads = null;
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
                    if (message.nodes != null && Object.hasOwnProperty.call(message, "nodes"))
                        object.nodes = $root.codescalpel.map.v1.NodeColumns.toObject(message.nodes, options, q + 1);
                    if (message.roads != null && Object.hasOwnProperty.call(message, "roads"))
                        object.roads = $root.codescalpel.map.v1.RoadColumns.toObject(message.roads, options, q + 1);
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
