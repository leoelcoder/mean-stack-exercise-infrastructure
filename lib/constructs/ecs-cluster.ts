import { Construct } from 'constructs';
import { Vpc } from 'aws-cdk-lib/aws-ec2';
import { NamespaceType } from 'aws-cdk-lib/aws-servicediscovery';
import { Cluster } from 'aws-cdk-lib/aws-ecs';

export interface WispokClusterProps {
    vpc: Vpc;
    cloudMapNamespace: string;
    name: string;
}

export class WispokCluster extends Construct {
    readonly cluster: Cluster;

    constructor(scope: Construct, id: string, props: WispokClusterProps) {
        super(scope, id);
    
        this.cluster = new Cluster(this, id, {
            vpc: props.vpc,
            clusterName: props.name,
            enableFargateCapacityProviders: true,
            defaultCloudMapNamespace: {
                name: props.cloudMapNamespace,
                type: NamespaceType.DNS_PRIVATE,
                vpc: props.vpc
            }
        });
    }
}